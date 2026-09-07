import os
import asyncio
import json
import asyncpg
from openai import AsyncOpenAI
from core.database import get_async_db_connection 
from utils.ast_analyzer import analyze_c_code
from agents.prompts import get_proactive_tutor_prompt
from api.websockets import manager

client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

async def get_error_history_from_db(user_id: str, level_id: int):
    """查詢該使用者在特定關卡最近的 5 筆錯誤紀錄，以分析其根本弱點。"""
    # 🌟 修改：從連線池取得物件
    pool = await get_async_db_connection()
    try:
        # 🌟 修改：使用 async with pool.acquire() 借用連線，區塊結束自動歸還
        async with pool.acquire() as conn:
            query = """
                SELECT error_message
                FROM submission_logs
                WHERE user_id = $1 AND level_id = $2 AND status = 'error'
                ORDER BY created_at DESC
                LIMIT 5;
            """
            rows = await conn.fetch(query, int(user_id), level_id)
            return [row["error_message"] for row in rows]
    except Exception as e:
        print(f"[查詢錯誤紀錄失敗]: {e}")
        return []

async def generate_proactive_material(level_id: int, error_history: list):
    """呼叫 OpenAI 生成專屬補救教材"""
    if not error_history:
        return None
    
    error_summary = "\n".join([f"錯誤 {i+1}: {err}" for i, err in enumerate(error_history)])
    
    system_prompt = """
    你是穿山甲助教。學生在同一關卡連續失敗，請根據他們的錯誤紀錄，
    產生一道「極度簡單的觀念小測驗(單選題)」，幫他們重建信心並釐清盲點。
    請務必且只能回傳 JSON 格式：
    {
        "question": "（用溫暖關心的語氣，點出他們可能卡住的觀念，並附上小測驗，可使用 <br> 換行）",
        "choices": [
            { "text": "A. ...", "is_correct": false, "feedback": "..." },
            { "text": "B. ...", "is_correct": true, "feedback": "..." }
        ]
    }
    """
    
    user_prompt = f"關卡 ID: {level_id}\n近期錯誤紀錄：\n{error_summary}"
    
    try:
        print(f"[背景大腦] 正在為學生量身打造補救教材...")
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
            response_format={"type": "json_object"}
        )
        content = json.loads(response.choices[0].message.content)
        print("[背景大腦] 個人化教材已生成！")
        return content
    except Exception as e:
        print(f"[生成教材錯誤]: {e}")
        return None

# ==============================================================
# 即時事件觸發檢查 (Event-Driven Intervention)
# ==============================================================
async def check_and_intervene(user_id: str, level_id: int):
    """當學生提交錯誤時，立即檢查是否需要主動介入"""
    # 🌟 修改：改用連線池
    pool = await get_async_db_connection()
    try:
        # 🌟 修改：使用連線池借用機制，取代原本手動開啟與關閉 conn
        async with pool.acquire() as conn:
            # 統計最近一小時內該關卡的失敗次數
            query = """
                SELECT COUNT(*) FROM submission_logs 
                WHERE user_id = $1 AND level_id = $2 AND status = 'error' 
                AND is_handled = FALSE
                AND created_at > NOW() - INTERVAL '1 hour'
            """
            count = await conn.fetchval(query, int(user_id), level_id)

            if count >= 5:
                print(f"[主動介入] 偵測到 User {user_id} 已累積 {count} 次錯誤，啟動關懷...")
                
                # 1. 抓取最近 5 次的錯誤紀錄與程式碼
                query_logs = """
                    SELECT error_message, code 
                    FROM submission_logs 
                    WHERE user_id = $1 AND level_id = $2 AND status = 'error' 
                    ORDER BY created_at DESC 
                    LIMIT 5
                """
                logs = await conn.fetch(query_logs, int(user_id), level_id)
                
                error_summaries = [record['error_message'] for record in logs if record['error_message']]
                combined_errors = "\n".join(error_summaries)

                # 2. 抓取最新一次的程式碼交給 AST
                latest_code = logs[0]['code'] if logs and logs[0]['code'] else ""
                ast_report = analyze_c_code(latest_code)

                # 3. 抓取關卡目標
                query_level = "SELECT title, description FROM level WHERE level_id = $1"
                level_info = await conn.fetchrow(query_level, level_id)
                level_title = level_info['title'] if level_info else "未知關卡"
                level_desc = level_info['description'] if level_info else ""

                # 4. 呼叫外部 Prompt
                prompt = get_proactive_tutor_prompt(
                    level_id=level_id,
                    level_title=level_title,
                    level_desc=level_desc,
                    ast_report=ast_report,
                    latest_code=latest_code,
                    combined_errors=combined_errors
                )

                # 呼叫 OpenAI API
                response = await client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[{"role": "user", "content": prompt}],
                    response_format={"type": "json_object"}
                )
                
                ai_content = response.choices[0].message.content
                quiz_data = json.loads(ai_content)

                # 🌟 新增：Token 消耗紀錄 (主動關懷推播)
                # ==========================================
                total_tokens = response.usage.total_tokens if response.usage else 0
                try:
                    await conn.execute(
                        "INSERT INTO api_token_logs (user_id, level_id, feature_name, model_used, total_tokens) VALUES ($1, $2, $3, $4, $5)",
                        int(user_id), level_id, "proactive_tutor", "gpt-4o-mini", total_tokens
                    )
                except Exception as db_err:
                    print(f"⚠️ Token 紀錄寫入失敗 (Proactive Tutor): {db_err}")
                # ==========================================

                # 透過 WebSocket 推播給前端
                await manager.send_personal_json(str(user_id), {
                    "type": "proactive_help",
                    "data": quiz_data
                })

                # 介入後將這些錯誤紀錄標記為已處理，而非刪除
                await conn.execute(
                    "UPDATE submission_logs SET is_handled = TRUE WHERE user_id = $1 AND level_id = $2 AND status = 'error' AND is_handled = FALSE", 
                    int(user_id), level_id
                )
                print("[主動介入] 推播成功並重置計數器狀態！")

    except Exception as e:
        print(f"[即時監控錯誤]: {e}")

# ==============================================================
# 保留原本的定期輪詢機制 (作為備用防護網)
# ==============================================================
async def proactive_monitoring_task():
    print("主動式穿山甲助教已啟動 (定期巡視模式)...")
    while True:
        await asyncio.sleep(60) # 改為每 60 秒巡視一次當作保底即可
        pass