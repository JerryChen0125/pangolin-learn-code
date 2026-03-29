import os
import json
from fastapi import APIRouter, Cookie, HTTPException
from typing import Optional
from openai import AsyncOpenAI
import core.database as db
from agents.prompts import ANALYSIS_SYSTEM_PROMPT
from datetime import datetime, timedelta

router = APIRouter(tags=["Analysis"])
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# 🌟 2026 最新修復版教材資料庫 (W3Schools + 良葛格學習筆記)
TEACHING_RESOURCES = {
    "基礎語法": [
        {"title": "C 語言語法基礎 (W3Schools)", "url": "https://www.w3schools.com/c/c_syntax.php"},
        {"title": "Hello! World! (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/HelloWorld.html"}
    ],
    "變數": [
        {"title": "C 語言變數與資料型態 (W3Schools)", "url": "https://www.w3schools.com/c/c_variables.php"},
        {"title": "變數宣告與型態 (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/Variable.html"}
    ],
    "輸入輸出": [
        {"title": "C 語言使用者輸入 (W3Schools)", "url": "https://www.w3schools.com/c/c_user_input.php"},
        {"title": "標準輸入 printf 與 scanf (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/PrintfScanf.html"}
    ],
    "條件判斷": [
        {"title": "C 語言條件判斷 (W3Schools)", "url": "https://www.w3schools.com/c/c_conditions.php"},
        {"title": "if 條件判斷 (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/IfStatement.html"}
    ],
    "迴圈": [
        {"title": "C 語言 for 迴圈 (W3Schools)", "url": "https://www.w3schools.com/c/c_for_loop.php"},
        {"title": "for 迴圈控制 (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/ForLoop.html"}
    ],
    "陣列": [
        {"title": "C 語言陣列 Arrays (W3Schools)", "url": "https://www.w3schools.com/c/c_arrays.php"},
        {"title": "一維陣列基礎 (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/OneDimArray.html"}
    ],
    "指標": [
        {"title": "C 語言指標 Pointers (W3Schools)", "url": "https://www.w3schools.com/c/c_pointers.php"},
        {"title": "指標與位址 (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/Pointer.html"}
    ],
    "函數": [
        {"title": "C 語言函數 Functions (W3Schools)", "url": "https://www.w3schools.com/c/c_functions.php"},
        {"title": "函式簡介與使用 (良葛格學習筆記)", "url": "https://openhome.cc/Gossip/CGossip/FunctionABC.html"}
    ]
}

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
            
            # 🔍 關鍵升級：去 submission_logs 查查看，上次快取之後，有沒有出現「新的錯誤」？
            new_error_query = """
                SELECT COUNT(*) FROM submission_logs 
                WHERE user_id = $1 AND level_id = $2 AND status = 'error' AND created_at > $3
            """
            new_errors_count = await conn.fetchval(new_error_query, uid, level_id, last_updated)

            if new_errors_count == 0:
                # 命中快取！沒有新錯誤，代表舊的診斷書 100% 準確
                print(f"🚀 命中快取！沒有發現新錯誤，直接回傳第 {level_id} 關的舊診斷書！")
                return json.loads(cache_record['analysis_data'])
            else:
                # 發現新錯誤！快取失效！
                print(f"⚠️ 發現 {new_errors_count} 筆新錯誤！快取失效，準備重新呼叫 AI 醫生...")
        # ==========================================
        # 🌟 2. 沒快取或已過期，準備呼叫 AI (Cache Miss)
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
        
        # 配對教學連結
        trusted_links = []
        tags_from_ai = report_data.get("concept_tags", [])
        for tag in tags_from_ai:
            if tag in TEACHING_RESOURCES:
                trusted_links.extend(TEACHING_RESOURCES[tag])
        report_data["trusted_links"] = trusted_links[:4]

        # ==========================================
        # 🌟 3. 將新的診斷結果存入快取 (Update Cache)
        # ==========================================
        upsert_query = """
            INSERT INTO analysis_cache (user_id, level_id, analysis_data, last_updated)
            VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
            ON CONFLICT (user_id, level_id) 
            DO UPDATE SET analysis_data = EXCLUDED.analysis_data, last_updated = CURRENT_TIMESTAMP;
        """
        # 將 dict 轉回 JSON 字串存入資料庫
        await conn.execute(upsert_query, uid, level_id, json.dumps(report_data))

        return report_data

    except Exception as e:
        print(f"分析 API 錯誤: {e}")
        raise HTTPException(status_code=500, detail="大腦分析中斷")
    finally:
        await conn.close()