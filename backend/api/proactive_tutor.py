import asyncio
import os
import json
import asyncpg
from openai import AsyncOpenAI
from dotenv import load_dotenv

# 🌟 引入 WebSocket 管理員
from api.websockets import manager 

# 🌟 初始化
load_dotenv()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

async def get_error_history_from_db(user_id: str, level_id: int):
    """查詢該使用者在特定關卡最近的 5 筆錯誤紀錄，以分析其根本弱點。"""
    db_url = os.getenv("DATABASE_URL")
    try:
        conn = await asyncpg.connect(db_url)
        query = """
            SELECT raw_error
            FROM submission_logs
            WHERE user_id = $1 AND level_id = $2 AND status = 'error'
            ORDER BY created_at DESC
            LIMIT 5;
        """
        rows = await conn.fetch(query, int(user_id), level_id)
        await conn.close()
        return [row["raw_error"] for row in rows]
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
# 🌟 遺失的拼圖：即時事件觸發檢查 (Event-Driven Intervention)
# ==============================================================
async def check_and_intervene(user_id: str, level_id: int):
    """當學生送出錯誤時，立刻檢查是否達到介入標準"""
    db_url = os.getenv("DATABASE_URL")
    try:
        conn = await asyncpg.connect(db_url)
        # 檢查該學生在這個關卡錯了幾次
        query = """
            SELECT COUNT(*) FROM submission_logs 
            WHERE user_id = $1 AND level_id = $2 AND status = 'error' 
            AND created_at > NOW() - INTERVAL '1 hour'
        """
        count = await conn.fetchval(query, int(user_id), level_id)
        await conn.close()
        
        # 🌟 【Turbo 測試模式】: 設定只要錯 1 次就立刻觸發 (原本是 5 次)
        if count >= 5: 
            print(f"[即時監控] 發現 User {user_id} 在關卡 {level_id} 連續錯了 {count} 次！準備強制介入...")
            error_history = await get_error_history_from_db(user_id, level_id)
            payload = await generate_proactive_material(level_id, error_history)
            
            if payload:
                # 透過 WebSocket 推播給前端
                await manager.send_personal_json(user_id, {"type": "proactive_help", "payload": payload})
                print(f"已將強制關懷推播發送給 User {user_id}！")
                
                # 防呆機制：推播後清空錯誤紀錄，避免無限彈出
                conn = await asyncpg.connect(db_url)
                await conn.execute("DELETE FROM submission_logs WHERE user_id = $1 AND level_id = $2", int(user_id), level_id)
                await conn.close()
                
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