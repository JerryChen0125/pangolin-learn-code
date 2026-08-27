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
            # 🌟 新增：把 answers (作答明細) 一併撈出來
            record = await conn.fetchrow("SELECT score, answers FROM user_pretest WHERE user_id = $1", user_id)
            if record:
                # 處理 asyncpg 回傳 JSONB 可能為字串的情況
                ans_data = record["answers"]
                if isinstance(ans_data, str):
                    ans_data = json.loads(ans_data)
                    
                return {
                    "has_completed": True, 
                    "score": record["score"], 
                    "details": ans_data # 🌟 將批改細節傳給前端檢討用
                }
            else:
                return {"has_completed": False, "score": None}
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
            # 🌟 資安防護 1 (後端邏輯層)：強制檢查是否已經作答過
            # 即使駭客繞過前端畫面，直接用 Postman 打 API，也會在這裡被擋下
            existing_record = await conn.fetchrow("SELECT score FROM user_pretest WHERE user_id = $1", user_id)
            if existing_record:
                raise HTTPException(status_code=403, detail="您已經完成過前測，無法重複提交！")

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
            
            # 🌟 資安防護 2 (資料庫層)：寫入成績與作答明細
            # 拿掉原本的 ON CONFLICT DO NOTHING，因為如果發生極端併發攻擊 (Race Condition) 導致重複寫入，
            # 資料庫的 PRIMARY KEY 約束會強制引發例外錯誤，進入下方的 except 區塊，達到完美防禦
            await conn.execute(
                "INSERT INTO user_pretest (user_id, score, answers) VALUES ($1, $2, $3)",
                user_id, score, json.dumps(details)
            )
            
        # 回傳成績的同時，也把批改完的 details 丟給前端
        return {"success": True, "score": score, "details": details}
        
    except HTTPException:
        # 捕捉我們自己丟出的 403 錯誤，直接往外拋
        raise
    except Exception as e:
        print(f"前測成績儲存失敗: {e}")
        # 如果是重複寫入引發的資料庫錯誤，也會在這裡被攔截並回傳 500
        raise HTTPException(status_code=500, detail="成績儲存失敗或已存在紀錄")