import os
import json
from fastapi import APIRouter, Cookie, HTTPException
from typing import Optional
from openai import AsyncOpenAI
import core.database as db
from agents.prompts import ANALYSIS_SYSTEM_PROMPT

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
        query = """
            SELECT code, raw_error FROM submission_logs 
            WHERE user_id = $1 AND level_id = $2 AND status = 'error'
            ORDER BY created_at DESC LIMIT 5
        """
        logs = await conn.fetch(query, uid, level_id)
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
        
        # 取得 AI 回傳的 JSON (裡面只有 concept_tags，沒有網址)
        report_data = json.loads(response.choices[0].message.content)
        
        # 🌟 核心邏輯：Python 根據 AI 給的 tag，去字典裡拿真正的網址
        trusted_links = []
        tags_from_ai = report_data.get("concept_tags", [])
        
        for tag in tags_from_ai:
            if tag in TEACHING_RESOURCES:
                # 🌟 關鍵修改：因為現在字典裡是陣列，所以要把 append 換成 extend 
                trusted_links.extend(TEACHING_RESOURCES[tag])
        
        # 🌟 貼心防護：如果 AI 給了兩個標籤，陣列裡就會有 4 個連結。
        # 為了避免畫面被連結塞爆，我們只取最前面的 4 個推薦！
        report_data["trusted_links"] = trusted_links[:4]
        
        return report_data

    except Exception as e:
        print(f"分析 API 錯誤: {e}")
        raise HTTPException(status_code=500, detail="大腦分析中斷")
    finally:
        await conn.close()