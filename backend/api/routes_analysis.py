# backend/api/routes_analysis.py
import os
import json
import asyncpg
from fastapi import APIRouter, HTTPException, Depends
from api.dependencies import get_current_user
from typing import Optional, List
from openai import AsyncOpenAI
import core.database as db
from agents.prompts import ANALYSIS_SYSTEM_PROMPT
from rag import get_links_for_dashboard

router = APIRouter(tags=["Analysis"])
# 建議 API_KEY 讀取失敗時給予提示
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY", "your_key_here"))

# ==========================================
# 🌟 1. AI 深度分析 API (已修正驗證與欄位)
# ==========================================
@router.get("/api/user/analysis/{level_id}")
async def get_personal_learning_report(level_id: int, user_id: int = Depends(get_current_user)):
    # 🌟 修正：統一使用 Depends(get_current_user)，確保 uid 是正確的整數
    uid = user_id 
    # 🌟 修正：建議統一連線方式
    db_url = os.getenv("DATABASE_URL")
    conn = await asyncpg.connect(db_url)
    
    try:
        # 1. 檢查快取
        cache_query = "SELECT analysis_data, last_updated FROM analysis_cache WHERE user_id = $1 AND level_id = $2"
        cache_record = await conn.fetchrow(cache_query, uid, level_id)

        if cache_record:
            last_updated = cache_record['last_updated']
            new_error_query = """
                SELECT COUNT(*) FROM submission_logs 
                WHERE user_id = $1 AND level_id = $2 AND status = 'error' AND created_at > $3
            """
            new_errors_count = await conn.fetchval(new_error_query, uid, level_id, last_updated)

            if new_errors_count == 0:
                return json.loads(cache_record['analysis_data'])

        # 2. 準備呼叫 AI (Cache Miss)
        # 🌟 修正：欄位名與 db.sql 同步為 error_message
        log_query = """
            SELECT code, error_message FROM submission_logs 
            WHERE user_id = $1 AND level_id = $2 AND status = 'error'
            ORDER BY created_at DESC LIMIT 5
        """
        logs = await conn.fetch(log_query, uid, level_id)

        if not logs:
            return {"status": "no_data", "message": "目前還沒有失敗紀錄，繼續保持喔！"}

        # 🌟 修正：使用 l['error_message'] 解決 KeyError: 'raw_error'
        system_prompt = ANALYSIS_SYSTEM_PROMPT.format(
            level_id=level_id,
            error_history="\n".join([f"- {l['error_message']}" for l in logs if l['error_message']]),
            latest_code=logs[0]['code']
        )

        response = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": system_prompt}],
            response_format={"type": "json_object"}
        )
        
        report_data = json.loads(response.choices[0].message.content)
        
        # 3. RAG 檢索推薦連結
        ai_summary = report_data.get("summary", "基礎語法")
        trusted_links = await get_links_for_dashboard(ai_summary)
        report_data["trusted_links"] = trusted_links

        # 4. 更新快取
        upsert_query = """
            INSERT INTO analysis_cache (user_id, level_id, analysis_data, last_updated)
            VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
            ON CONFLICT (user_id, level_id) 
            DO UPDATE SET analysis_data = EXCLUDED.analysis_data, last_updated = CURRENT_TIMESTAMP;
        """
        await conn.execute(upsert_query, uid, level_id, json.dumps(report_data))

        return report_data

    except Exception as e:
        print(f"分析 API 錯誤: {e}")
        raise HTTPException(status_code=500, detail="分析功能暫時維護中")
    finally:
        await conn.close()

# ==========================================
# 🌟 2. 錯誤時光機 API (已修正型別與欄位)
# ==========================================
@router.get("/api/user/timeline/{level_id}")
async def get_level_timeline(level_id: int, user_id: int = Depends(get_current_user)):
    db_url = os.getenv("DATABASE_URL")
    conn = await asyncpg.connect(db_url)
    try:
        # 🌟 修正：確保 uid 與 lid 均為整數，徹底解決 DataError [cite: 13]
        uid = int(user_id)
        lid = int(level_id)

        # 🌟 修正：欄位名對齊 db.sql 結構 [cite: 11]
        query = """
            SELECT submission_id, status, created_at as time, code, error_message 
            FROM submission_logs 
            WHERE user_id = $1 AND level_id = $2
            ORDER BY created_at ASC;
        """
        rows = await conn.fetch(query, uid, lid)

        timeline = []
        for row in rows:
            timeline.append({
                "time": row["time"].strftime("%Y-%m-%d %H:%M:%S") if row["time"] else "未知時間",
                "status": row["status"],
                "code": row["code"],
                # 🌟 修正：對齊前端期待的 "error" 鍵值
                "error": row["error_message"] if row["error_message"] else "無報錯"
            })
        return {"timeline": timeline}
    except Exception as e:
        print(f"時光機 API 錯誤: {e}")
        return {"timeline": [], "message": "載入失敗"}
    finally:
        await conn.close()