# backend/api/routes_pretest.py
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import json
import core.database as db
from api.dependencies import get_current_user

router = APIRouter(tags=["Pretest"])

class PretestSubmit(BaseModel):
    answers: dict

@router.get("/api/pretest/status")
async def check_pretest_status(user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            record = await conn.fetchrow("SELECT score FROM user_pretest WHERE user_id = $1", user_id)
            return {"has_completed": bool(record), "score": record["score"] if record else None}
    except Exception as e:
        raise HTTPException(status_code=500, detail="狀態檢查失敗")

@router.get("/api/pretest/questions")
async def get_pretest_questions(user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            # 🌟 新增：從資料庫撈取 explanation 欄位
            query = "SELECT question_id, image_url, question_text, options, explanation FROM pretest_questions ORDER BY question_id ASC;"
            rows = await conn.fetch(query)
            
            safe_q = []
            for row in rows:
                # 處理 asyncpg 回傳 JSONB 可能為字串或 list 的情況
                opts = row["options"]
                if isinstance(opts, str):
                    opts = json.loads(opts)
                    
                # 傳給前端時拔除 answer 欄位，防止作弊
                safe_q.append({
                    "id": row["question_id"],
                    "image": row["image_url"], # 若資料庫為 NULL，這裡會是 None，轉 JSON 後變成 null
                    "text": row["question_text"],
                    "options": opts,
                    "explanation": row["explanation"] # 🌟 將詳解一起丟給前端
                })
            return {"questions": safe_q}
    except Exception as e:
        print(f"取得前測題目失敗: {e}")
        raise HTTPException(status_code=500, detail="題目載入失敗")

@router.post("/api/pretest/submit")
async def submit_pretest(req: PretestSubmit, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            # 撈取正確答案來做比對
            query = "SELECT question_id, correct_answer_index FROM pretest_questions;"
            rows = await conn.fetch(query)
            
            # 將正確答案轉為字典方便查詢 { "1": 0, "2": 1, ... }
            db_answers = {str(row["question_id"]): row["correct_answer_index"] for row in rows}
            
            score = 0
            details = {}
            
            for q_id_str, correct_idx in db_answers.items():
                user_ans = req.answers.get(q_id_str)
                
                # 處理未作答的情況
                if user_ans is not None:
                    user_ans = int(user_ans)
                    
                is_correct = (user_ans == correct_idx)
                # 一題10分
                if is_correct:
                    score += 10
                    
                details[q_id_str] = {
                    "user_answer": user_ans, 
                    "correct_answer": correct_idx, 
                    "is_correct": is_correct
                }
            
            # 寫入成績與作答明細 (如果有衝突代表已做過，忽略或更新皆可，這邊採保留第一次成績)
            await conn.execute(
                "INSERT INTO user_pretest (user_id, score, answers) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO NOTHING",
                user_id, score, json.dumps(details)
            )
            
        # 回傳成績的同時，也把批改完的 details 丟給前端
        return {"success": True, "score": score, "details": details}
    except Exception as e:
        print(f"前測成績儲存失敗: {e}")
        raise HTTPException(status_code=500, detail="成績儲存失敗")