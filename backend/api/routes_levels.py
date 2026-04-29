from fastapi import APIRouter, HTTPException, Cookie, BackgroundTasks, Depends
from typing import Optional
from psycopg2.extras import RealDictCursor

import core.database as db
from models.schemas import JudgeRequest
from judge import run_c_code_with_testcases
from api.proactive_tutor import check_and_intervene
from api.dependencies import get_current_user

router = APIRouter()

@router.get("/api/levels")
async def get_all_levels(user_id: int = Depends(get_current_user)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = user_id
        cur.execute("""
            INSERT INTO users (user_id, username, password, usertype) 
            VALUES (1, '測試玩家', 'testpass', 'user') 
            ON CONFLICT (user_id) DO NOTHING
        """)
        conn.commit()

        cur.execute("SELECT level_id AS id, title, petals, pass_crystal, repeat_pass_fertilizer FROM level WHERE active = TRUE ORDER BY level_id ASC")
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
async def get_level_detail(level_id: int, user_id: int = Depends(get_current_user)):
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
async def judge_specific_level(level_id: int, req: JudgeRequest, background_tasks: BackgroundTasks, user_id: int = Depends(get_current_user)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = user_id
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s", (level_id,))
        testcases = cur.fetchall()
        
        results = run_c_code_with_testcases(req.code, testcases)

        status_for_log = 'success' if results["status"] == "success" else 'error'
        raw_error_log = results.get("output", results.get("raw_error", ""))[:1000]
        
        # 1. 紀錄提交日誌
        cur.execute(
            "INSERT INTO submission_logs (user_id, level_id, status, raw_error, code) VALUES (%s, %s, %s, %s, %s)",
            (uid, level_id, status_for_log, raw_error_log, req.code)
        )
        conn.commit() 

        # 🌟 2. 處理主動介入邏輯 (不要在這裡寫 return！)
        is_proactive = False
        if status_for_log == 'error':
            # 檢查是否達到 5 次錯誤
            cur.execute("""
                SELECT COUNT(*) FROM submission_logs 
                WHERE user_id = %s AND level_id = %s AND status = 'error' 
                AND created_at > NOW() - INTERVAL '1 hour'
            """, (uid, level_id))
            error_count = cur.fetchone()['count']
            
            if error_count >= 5:
                is_proactive = True
            
            # 觸發背景大腦 (AST 分析等)
            background_tasks.add_task(check_and_intervene, str(uid), level_id)

        # 🌟 3. 處理成功通關邏輯 (如果是 success 就會跑這塊，不會再是灰色了！)
        if results["status"] == "success":
            cur.execute("SELECT * FROM user_level WHERE user_id = %s AND level_id = %s", (uid, level_id))
            record = cur.fetchone()

            if not record:
                cur.execute("INSERT INTO user_level (user_id, level_id, status, time_spent) VALUES (%s, %s, 'completed', %s)", (uid, level_id, req.time_spent))

                # 🌟 第一次通關獎勵：獲得 10 花瓣 + 20 礦石 + 1 包肥料
                cur.execute("""
                    UPDATE users 
                    SET total_petals = COALESCE(total_petals, 0) + 10,
                        own_crystal = COALESCE(own_crystal, 0) + 20,
                        fertilizer = COALESCE(fertilizer, 0) + 1
                    WHERE user_id = %s
                """, (uid,))
                results["rewards"] = {"petals": 10, "crystals": 20, "fertilizer": 1, "is_first_time": True}
            else:
                old_time = record.get('time_spent')
                if old_time is None or req.time_spent < old_time:
                    cur.execute("UPDATE user_level SET status = 'completed', time_spent = %s WHERE user_id = %s AND level_id = %s", (req.time_spent, uid, level_id))
                else:
                    cur.execute("UPDATE user_level SET status = 'completed' WHERE user_id = %s AND level_id = %s", (uid, level_id))

                # 🌟 第二次以上重複通關獎勵：獲得 1 包肥料
                cur.execute("""
                    UPDATE users 
                    SET fertilizer = COALESCE(fertilizer, 0) + 1
                    WHERE user_id = %s
                """, (uid,))
                results["rewards"] = {"petals": 0, "crystals": 0, "fertilizer": 1, "is_first_time": False}
            
            conn.commit()

        # 🌟 4. 最後統一加上旗標並回傳 (全函數唯一的出口)
        results["is_proactive"] = is_proactive
        return results

    finally:
        cur.close()
        conn.close()