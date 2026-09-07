from fastapi import APIRouter, HTTPException, Cookie, BackgroundTasks, Depends
from typing import Optional
import asyncio  # 引入 asyncio 來使用背景執行緒

import core.database as db
from models.schemas import JudgeRequest
from judge import run_c_code_with_testcases
from api.proactive_tutor import check_and_intervene
from api.dependencies import get_current_user

router = APIRouter()

@router.get("/api/levels")
async def get_all_levels(user_id: int = Depends(get_current_user)):
    # 取得非同步連線池
    pool = await db.get_async_db_connection()
    try:
        uid = user_id
        async with pool.acquire() as conn:
            # %s 改為 $1，使用 conn.fetch
            levels_rows = await conn.fetch("SELECT level_id AS id, title, petals, pass_crystal, repeat_pass_fertilizer FROM level WHERE active = TRUE ORDER BY level_id ASC")
            
            # 將 Record 轉為可修改的 list of dict
            levels = [dict(row) for row in levels_rows]

            user_records_rows = await conn.fetch("SELECT level_id, time_spent FROM user_level WHERE user_id = $1 AND status = 'completed'", uid)
            user_records = {row['level_id']: row['time_spent'] for row in user_records_rows}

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

@router.get("/api/levels/{level_id}")
async def get_level_detail(level_id: int, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            # 使用 fetchrow 取得單筆資料，佔位符改為 $1
            level_row = await conn.fetchrow("""
                SELECT level_id, title, description, difficulty, label, 
                       input_description, output_description 
                FROM level 
                WHERE level_id = $1
            """, level_id)
            
            if not level_row:
                raise HTTPException(status_code=404, detail="找不到該關卡")

            # 取得範例測資
            examples_rows = await conn.fetch("""
                SELECT input_data, output_data 
                FROM testcases 
                WHERE level_id = $1
                LIMIT 2
            """, level_id)

            level_dict = dict(level_row) 
            level_dict["examples"] = [dict(ex) for ex in examples_rows]
                
            return level_dict
    except Exception as e:
        print(f"取得關卡詳情錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器錯誤")


@router.post("/api/judge/{level_id}")
async def judge_specific_level(level_id: int, req: JudgeRequest, background_tasks: BackgroundTasks, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        uid = user_id
        async with pool.acquire() as conn:
            # 1. 取得測資
            testcase_rows = await conn.fetch("SELECT input_data, output_data FROM testcases WHERE level_id = $1", level_id)
            testcases = [dict(tc) for tc in testcase_rows]
            
            # 呼叫判題核心 (這部分不牽涉 DB)
            # 使用 to_thread 包裝，將死等的 requests 丟到背景執行，徹底解決卡死問題
            results = await asyncio.to_thread(run_c_code_with_testcases, req.code, testcases)

            status = 'correct' if results["status"] == "success" else 'error'
            error_msg = results.get("output", results.get("raw_error", ""))[:1000]
            
            # 紀錄提交日誌
            await conn.execute(
                "INSERT INTO submission_logs (user_id, level_id, status, error_message, code) VALUES ($1, $2, $3, $4, $5)",
                uid, level_id, status, error_msg, req.code
            )

            # WebSocket 廣播最新摘要與動態給所有管理員
            # ==========================================
            try:
                username = await conn.fetchval("SELECT username FROM users WHERE user_id = $1", uid)
                event_text = f"成功通關了關卡 {level_id} 🎉" if results["status"] == "success" else f"在關卡 {level_id} 發生了錯誤"
                
                # 直接呼叫我們拆出來的輕量級摘要運算
                from api.routes_admin import get_summary_dashboard_data
                latest_summary = await get_summary_dashboard_data()

                ws_data = {
                    "type": "update",
                    "payload": {
                        "live_feed": {
                            "username": username or f"User_{uid}",
                            "event": event_text
                        },
                        "summary": latest_summary
                    }
                }
                
                from api.websockets import manager
                await manager.broadcast_admin(ws_data)
            except Exception as e:
                print(f"WS 推播動態牆失敗: {e}")
            # ==========================================
            
            # 2. 處理主動介入邏輯
            is_proactive = False
            if status == 'error':
                error_count = await conn.fetchval("""
                    SELECT COUNT(*) FROM submission_logs 
                    WHERE user_id = $1 AND level_id = $2 AND status = 'error' 
                    AND is_handled = FALSE
                    AND created_at > NOW() - INTERVAL '1 hour'
                """, uid, level_id)
                
                if error_count >= 5:
                    is_proactive = True
                
                background_tasks.add_task(check_and_intervene, str(uid), level_id)

            # 3. 處理成功通關邏輯
            if results["status"] == "success":
                #使用 transaction 確保獎勵發放的完整性
                async with conn.transaction():
                    record = await conn.fetchrow("SELECT * FROM user_level WHERE user_id = $1 AND level_id = $2", uid, level_id)

                    if not record:
                        await conn.execute("INSERT INTO user_level (user_id, level_id, status, time_spent) VALUES ($1, $2, 'completed', $3)", uid, level_id, req.time_spent)

                        # 第一次通關獎勵
                        await conn.execute("""
                            UPDATE users 
                            SET total_petals = COALESCE(total_petals, 0) + 10,
                                own_crystal = COALESCE(own_crystal, 0) + 20,
                                fertilizer = COALESCE(fertilizer, 0) + 1
                            WHERE user_id = $1
                        """, uid)
                        results["rewards"] = {"petals": 10, "crystals": 20, "fertilizer": 1, "is_first_time": True}
                    else:
                        old_time = record.get('time_spent')
                        if old_time is None or req.time_spent < old_time:
                            await conn.execute("UPDATE user_level SET status = 'completed', time_spent = $1 WHERE user_id = $2 AND level_id = $3", req.time_spent, uid, level_id)
                        else:
                            await conn.execute("UPDATE user_level SET status = 'completed' WHERE user_id = $1 AND level_id = $2", uid, level_id)

                        # 重複通關獎勵
                        await conn.execute("""
                            UPDATE users 
                            SET fertilizer = COALESCE(fertilizer, 0) + 1
                            WHERE user_id = $1
                        """, uid)
                        results["rewards"] = {"petals": 0, "crystals": 0, "fertilizer": 1, "is_first_time": False}

            results["is_proactive"] = is_proactive
            return results

    except Exception as e:
        print(f"判題 API 錯誤: {e}")
        raise HTTPException(status_code=500, detail="判題服務暫時不可用")