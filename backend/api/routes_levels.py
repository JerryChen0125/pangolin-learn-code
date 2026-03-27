from fastapi import APIRouter, HTTPException, Cookie, BackgroundTasks
from typing import Optional
from psycopg2.extras import RealDictCursor

import core.database as db
from models.schemas import JudgeRequest
from judge import run_c_code_with_testcases
from api.proactive_tutor import check_and_intervene

router = APIRouter()

@router.get("/api/levels")
async def get_all_levels(user_id: Optional[str] = Cookie(None)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = int(user_id) if user_id else db.CURRENT_LOGGED_IN_USER
        cur.execute("""
            INSERT INTO users (user_id, username, password, usertype) 
            VALUES (1, '測試玩家', 'testpass', 'user') 
            ON CONFLICT (user_id) DO NOTHING
        """)
        conn.commit()

        cur.execute("SELECT level_id AS id, title, petals, secondpass_petals, threepass_petals FROM level WHERE active = TRUE ORDER BY level_id ASC")
        levels = cur.fetchall()

        cur.execute("SELECT level_id, time_spent FROM user_level WHERE user_id = %s AND status = 'completed'", (uid,))
        user_records = {row['level_id']: row['time_spent'] for row in cur.fetchall()}

        max_completed = max(user_records.keys()) if user_records else 0

        for level in levels:
            lid = level['id']
            level['time_spent'] = user_records.get(lid) 
            
            if lid <= max_completed:
                level['status'] = 'completed'
            elif lid == max_completed + 1:
                level['status'] = 'unlocked'
            else:
                level['status'] = 'locked'

        return {"levels": levels}
    except Exception as e:
        print(f"取得關卡列表錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        conn.close()

@router.get("/api/levels/{level_id}")
async def get_level_detail(level_id: int):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 🌟 1. 取得關卡基本資訊 (包含輸入輸出說明)
        cur.execute("""
            SELECT level_id, title, description, difficulty, label, 
                   input_description, output_description 
            FROM level 
            WHERE level_id = %s
        """, (level_id,))
        level = cur.fetchone()
        
        if not level:
            raise HTTPException(status_code=404, detail="找不到該關卡")

        # 🌟 2. 取得該關卡的範例測資 (最多取前兩筆當作範例顯示)
        cur.execute("""
            SELECT input_data, output_data 
            FROM testcases 
            WHERE level_id = %s
            LIMIT 2
        """, (level_id,))
        examples = cur.fetchall()

        # 🌟 3. 將範例測資合併到關卡資訊中一起回傳
        # 轉換成普通 dict 以便加入新欄位
        level_dict = dict(level) 
        level_dict["examples"] = examples
            
        return level_dict
    finally:
        cur.close()
        conn.close()


@router.post("/api/judge/{level_id}")
async def judge_specific_level(level_id: int, req: JudgeRequest, background_tasks: BackgroundTasks, user_id: Optional[str] = Cookie(None)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = int(user_id) if user_id else db.CURRENT_LOGGED_IN_USER
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s", (level_id,))
        testcases = cur.fetchall()
        
        results = run_c_code_with_testcases(req.code, testcases)

        # 🌟 紀錄每一次的提交結果到 submission_logs
        status_for_log = 'success' if results["status"] == "success" else 'error'
        raw_error_log = results.get("output", results.get("raw_error", ""))[:1000] # 截斷避免過長
        
        cur.execute(
            "INSERT INTO submission_logs (user_id, level_id, status, raw_error) VALUES (%s, %s, %s, %s)",
            (uid, level_id, status_for_log, raw_error_log)
        )
        conn.commit() # 立即儲存提交紀錄

        # 🌟 新增：如果提交失敗，立即在背景觸發「主動關懷」檢查
        if status_for_log == 'error':
            background_tasks.add_task(check_and_intervene, str(uid), level_id)

        if results["status"] == "success":
            cur.execute("SELECT * FROM user_level WHERE user_id = %s AND level_id = %s", (uid, level_id))
            record = cur.fetchone()

            if not record:
                cur.execute("INSERT INTO user_level (user_id, level_id, status, time_spent) VALUES (%s, %s, 'completed', %s)", (uid, level_id, req.time_spent))
            else:
                old_time = record.get('time_spent')
                if old_time is None or req.time_spent < old_time:
                    cur.execute("UPDATE user_level SET status = 'completed', time_spent = %s WHERE user_id = %s AND level_id = %s", (req.time_spent, uid, level_id))
                else:
                    cur.execute("UPDATE user_level SET status = 'completed' WHERE user_id = %s AND level_id = %s", (uid, level_id))
            
            conn.commit()

        return results
    finally:
        cur.close()
        conn.close()