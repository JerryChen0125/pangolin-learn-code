# backend/api/routes_analysis.py
import os
import json
from fastapi import APIRouter, HTTPException, Depends
from api.dependencies import get_current_user
from openai import AsyncOpenAI
import core.database as db
from agents.prompts import ANALYSIS_SYSTEM_PROMPT
from utils.ast_analyzer import analyze_c_code 

router = APIRouter(tags=["Analysis"])
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY", "your_key_here"))

@router.get("/api/user/analysis/{level_id}")
async def get_personal_learning_report(level_id: int, user_id: int = Depends(get_current_user)):
    uid = user_id
    pool = await db.get_async_db_connection()
    
    try:
        # ==========================================
        # 1. 檢查快取與取得錯誤紀錄
        # 查完立即釋放 DB connection
        # ==========================================
        async with pool.acquire() as conn:
            cache_query = """
                SELECT analysis_data, last_updated
                FROM analysis_cache
                WHERE user_id = $1 AND level_id = $2
            """
            cache_record = await conn.fetchrow(cache_query, uid, level_id)

            if cache_record:
                last_updated = cache_record['last_updated']

                new_error_query = """
                    SELECT COUNT(*) FROM submission_logs 
                    WHERE user_id = $1
                    AND level_id = $2
                    AND status = 'error'
                    AND created_at > $3
                """
                new_errors_count = await conn.fetchval(
                    new_error_query,
                    uid,
                    level_id,
                    last_updated
                )

                if new_errors_count == 0:
                    cached_data = json.loads(cache_record['analysis_data'])

                    # 相容舊版快取，只回傳溫馨建議，不補查教材或回傳能力評分。
                    return {"summary": cached_data["summary"]}

            # Cache Miss，取得最近 5 筆錯誤
            log_query = """
                SELECT code, error_message FROM submission_logs 
                WHERE user_id = $1 AND level_id = $2 AND status = 'error'
                ORDER BY created_at DESC LIMIT 5
            """
            logs = await conn.fetch(log_query, uid, level_id)

        # 到這裡 DB connection 已經歸還 pool

        if not logs:
            return {
                "status": "no_data",
                "message": "目前還沒有失敗紀錄，繼續保持喔！"
            }

        # ==========================================
        # 2. AST 與 Prompt 處理
        # 不需要 DB connection
        # ==========================================
        latest_code = logs[0]['code']
        ast_report = analyze_c_code(latest_code)

        system_prompt = ANALYSIS_SYSTEM_PROMPT.format(
            level_id=level_id,
            error_history="\n".join([
                f"- {l['error_message']}"
                for l in logs
                if l['error_message']
            ]),
            latest_code=latest_code
        )

        # 將 AST 報告附加到 Prompt 尾端
        system_prompt += f"\n\n【AST 語法樹靜態分析報告】\n{ast_report}"

        # ==========================================
        # 3. 呼叫 AI
        # 等待 OpenAI 期間不占 DB connection
        # ==========================================
        response = await client.chat.completions.create(
            model="gpt-5.4-mini",
            messages=[
                {
                    "role": "user",
                    "content": system_prompt
                }
            ],
            response_format={"type": "json_object"}
        )
        
        report_data = {
            "summary": json.loads(
                response.choices[0].message.content
            )["summary"]
        }

        total_tokens = (
            response.usage.total_tokens
            if response.usage
            else 0
        )

        # ==========================================
        # 4. 寫入 Token 紀錄與分析快取
        # 真正需要 DB 時才重新取得 connection
        # ==========================================
        async with pool.acquire() as conn:
            try:
                await conn.execute(
                    "INSERT INTO api_token_logs (user_id, level_id, feature_name, model_used, total_tokens) VALUES ($1, $2, $3, $4, $5)",
                    uid,
                    level_id,
                    "learning_analysis",
                    "gpt-5.4-mini",
                    total_tokens
                )
            except Exception as db_err:
                print(f"⚠️ Token 紀錄寫入失敗 (Learning Analysis): {db_err}")

            # 更新文字建議快取
            upsert_query = """
                INSERT INTO analysis_cache (
                    user_id,
                    level_id,
                    analysis_data,
                    last_updated
                )
                VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, level_id)
                DO UPDATE SET
                    analysis_data = EXCLUDED.analysis_data,
                    last_updated = CURRENT_TIMESTAMP;
            """

            await conn.execute(
                upsert_query,
                uid,
                level_id,
                json.dumps(report_data)
            )

        return report_data

    except Exception as e:
        print(f"分析 API 錯誤: {e}")
        raise HTTPException(
            status_code=500,
            detail="分析功能暫時維護中"
        )

# ==========================================
# 2. 錯誤時光機 API (升級 CoT 思維鏈)
# ==========================================
ERROR_TRANSLATOR_PROMPT = """
你是一位資深的 C 語言助教。請將下方的 GCC 編譯錯誤資訊轉化為結構化的 JSON 診斷報告。
請務必採用「思維鏈 (Chain-of-Thought)」技巧，先一步步推導錯誤原因，再給出結論。
請注意：
1. 分類必須為：語法錯誤、連結錯誤、語意錯誤、或執行期錯誤。
2. 'reasoning_steps' 請寫下你的推論過程（例如：看到 expected ';'，推測是上一行漏掉分號）。
3. 'simplified' 欄位請用白話文描述最終結論。
4. 'hint' 提供一個具體的修正方向。

輸出格式範例：
{{
  "reasoning_steps": "編譯器在第 10 行報錯，提示 expected ';' before 'return'。通常這代表第 9 行的敘述結束時忘記加上分號。",
  "category": "語法錯誤",
  "simplified": "漏掉分號",
  "hint": "請檢查第 9 行結尾是否忘記加上分號 ';'"
}}
"""

@router.get("/api/user/timeline/{level_id}")
async def get_level_timeline(level_id: int, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            # 查詢 submission_logs 
            query = """
                SELECT submission_id, status, created_at AT TIME ZONE 'Asia/Taipei' as time, code, error_message 
                FROM submission_logs 
                WHERE user_id = $1 AND level_id = $2
                ORDER BY created_at DESC LIMIT 10;
            """
            rows = await conn.fetch(query, user_id, level_id)

            timeline = []
            for row in rows:
                item = {
                    "id": row["submission_id"],
                    "time": row["time"].strftime("%m/%d %H:%M"),
                    "status": row["status"],
                    "code": row["code"],
                    "raw_error": row["error_message"] or ""
                }

                if row["status"] == 'error' and row["error_message"]:
                    try:
                        response = await client.chat.completions.create(
                            model="gpt-5.4-mini",
                            messages=[
                                {"role": "system", "content": ERROR_TRANSLATOR_PROMPT},
                                {"role": "user", "content": row["error_message"]}
                            ],
                            response_format={"type": "json_object"}
                        )
                        item["refined"] = json.loads(response.choices[0].message.content)

                        # ==========================================
                        total_tokens = response.usage.total_tokens if response.usage else 0
                        try:
                            await conn.execute(
                                "INSERT INTO api_token_logs (user_id, level_id, feature_name, model_used, total_tokens) VALUES ($1, $2, $3, $4, $5)",
                                user_id, level_id, "error_timeline", "gpt-5.4-mini", total_tokens
                            )
                        except Exception as db_err:
                            print(f"⚠️ Token 紀錄寫入失敗 (Error Timeline): {db_err}")
                        # ==========================================
                    except:
                        item["refined"] = {"category": "未知錯誤", "simplified": "助教正在努力解析中...", "hint": "請先檢查語法。"}
                
                timeline.append(item)
                
            return {"timeline": timeline}
    except Exception as e:
        print(f"時間軸 API 錯誤: {e}")
        raise HTTPException(status_code=500, detail="取得紀錄失敗")
