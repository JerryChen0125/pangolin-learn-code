# backend/api/routes_analysis.py
import os
import json
from fastapi import APIRouter, Cookie, HTTPException
from typing import Optional
from openai import AsyncOpenAI
import core.database as db
from agents.prompts import ANALYSIS_SYSTEM_PROMPT

# 🌟 匯入我們新寫好的 RAG 儀表板連結檢索函數
from rag import get_links_for_dashboard

router = APIRouter(tags=["Analysis"])
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# (原本寫死的 TEACHING_RESOURCES 已經光榮退役，被我們刪掉了！)

@router.get("/api/user/analysis/{level_id}")
async def get_personal_learning_report(level_id: int, user_id: Optional[str] = Cookie(None)):
    uid = int(user_id) if user_id else db.CURRENT_LOGGED_IN_USER
    conn = await db.get_async_db_connection()
    
    try:
        # ==========================================
        # 🌟 1. 智慧檢查快取 (Smart Cache Check)
        # ==========================================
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
                print(f"🚀 命中快取！沒有發現新錯誤，直接回傳第 {level_id} 關的舊診斷書！")
                return json.loads(cache_record['analysis_data'])
            else:
                print(f"⚠️ 發現 {new_errors_count} 筆新錯誤！快取失效，準備重新呼叫 AI 醫生...")

        # ==========================================
        # 🌟 2. 準備呼叫 AI (Cache Miss)
        # ==========================================
        print(f"🧠 快取過期或不存在，啟動 AI 深度分析第 {level_id} 關...")
        
        log_query = """
            SELECT code, raw_error FROM submission_logs 
            WHERE user_id = $1 AND level_id = $2 AND status = 'error'
            ORDER BY created_at DESC LIMIT 5
        """
        logs = await conn.fetch(log_query, uid, level_id)
        if not logs:
            return {"status": "no_data", "message": "目前還沒有失敗紀錄，繼續保持喔！"}

        system_prompt = ANALYSIS_SYSTEM_PROMPT.format(
            level_id=level_id,
            error_history="\n".join([f"- {l['raw_error']}" for l in logs]),
            latest_code=logs[0]['code']
        )

        response = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": system_prompt}],
            response_format={"type": "json_object"}
        )
        
        report_data = json.loads(response.choices[0].message.content)
        
        # ==========================================
        # 🌟 3. RAG 檢索增強：自動從 links 資料夾找網址
        # ==========================================
        # 為了容錯，如果 AI 沒有給 summary，我們就拿它的 concept_tags 來搜尋
        ai_summary = report_data.get("summary", "")
        if not ai_summary:
            ai_summary = " ".join(report_data.get("concept_tags", ["基礎語法"]))
            
        print(f"🔍 準備用 AI 總結進行向量搜尋: {ai_summary[:20]}...")
        
        # 呼叫你的強大 RAG 函數，自動把 Markdown 的網址萃取出來！
        trusted_links = await get_links_for_dashboard(ai_summary)
        report_data["trusted_links"] = trusted_links

        # ==========================================
        # 🌟 4. 將新的診斷結果存入快取 (Update Cache)
        # ==========================================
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
        raise HTTPException(status_code=500, detail="大腦分析中斷")
    finally:
        await conn.close()