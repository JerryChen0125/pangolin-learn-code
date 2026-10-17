from fastapi import APIRouter, HTTPException, Cookie, BackgroundTasks, Depends
from typing import Optional
import asyncio  # 引入 asyncio 來使用背景執行緒
import json
import core.database as db
from models.schemas import JudgeRequest
from judge import run_c_code_with_testcases
from api.proactive_tutor import check_and_intervene
from api.dependencies import get_current_user

router = APIRouter()

@router.get("/api/levels")
async def get_all_levels(label: Optional[str] = None, user_id: int = Depends(get_current_user)):
    # 取得非同步連線池
    pool = await db.get_async_db_connection()
    try:
        uid = user_id
        async with pool.acquire() as conn:
            if label and label.strip() and label.lower() != 'all':
                levels_rows = await conn.fetch("""
                    SELECT level_id AS id, title, petals, pass_crystal, repeat_pass_fertilizer, label 
                    FROM level 
                    WHERE active = TRUE AND (LOWER(label) = LOWER($1) OR (LOWER($1) LIKE 'basic concept%' AND LOWER(label) LIKE 'basic concept%'))
                    ORDER BY level_id ASC
                """, label.strip())
            else:
                levels_rows = await conn.fetch("""
                    SELECT level_id AS id, title, petals, pass_crystal, repeat_pass_fertilizer, label 
                    FROM level 
                    WHERE active = TRUE 
                    ORDER BY level_id ASC
                """)
            
            levels = [dict(row) for row in levels_rows]

            # 連同 pass_count 一起撈出
            user_records_rows = await conn.fetch(
                "SELECT level_id, time_spent, pass_count FROM user_level WHERE user_id = $1 AND status = 'completed'",
                uid
            )
            
            # 將資料轉換為字典，包含時間與通關次數
            user_records = {
                row['level_id']: {
                    'time_spent': row['time_spent'],
                    'pass_count': row['pass_count']
                }
                for row in user_records_rows
            }

        has_unlocked_next = False
        for level in levels:
            lid = level['id']
            record = user_records.get(lid, {})
            
            level['time_spent'] = record.get('time_spent')
            level['pass_count'] = record.get('pass_count') or 0
            
            if lid in user_records:
                level['status'] = 'completed'
            elif not has_unlocked_next:
                level['status'] = 'unlocked'
                has_unlocked_next = True
            else:
                level['status'] = 'locked'

        return {"levels": levels}
    except Exception as e:
        print(f"取得關卡列表錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/levels/labels")
async def get_level_labels(user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        uid = user_id
        async with pool.acquire() as conn:
            rows = await conn.fetch("""
                SELECT 
                    label,
                    COUNT(level_id) as total_count,
                    COUNT(CASE WHEN level_id IN (SELECT level_id FROM user_level WHERE user_id = $1 AND status = 'completed') THEN 1 END) as completed_count
                FROM level 
                WHERE active = TRUE AND label IS NOT NULL AND label != ''
                GROUP BY label
                ORDER BY CASE 
                    WHEN LOWER(label) LIKE '%basic concept%' THEN 1
                    WHEN LOWER(label) LIKE '%input%output%' THEN 2
                    WHEN LOWER(label) LIKE '%operation%' THEN 3
                    WHEN LOWER(label) LIKE '%flow control%' THEN 4
                    WHEN LOWER(label) LIKE '%loop%' THEN 5
                    WHEN LOWER(label) LIKE '%array%' THEN 6
                    WHEN LOWER(label) LIKE '%pointer%' THEN 7
                    ELSE 8
                END ASC, MIN(level_id) ASC
            """, uid)
            
            labels = [{
                "label": r["label"],
                "total": r["total_count"],
                "completed": r["completed_count"]
            } for r in rows]

            return {"labels": labels}
    except Exception as e:
        print(f"取得關卡主題列表錯誤: {e}")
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

        # ==========================================
        # 1. 取得測資，查完立即釋放 DB connection
        # ==========================================
        async with pool.acquire() as conn:
            testcase_rows = await conn.fetch(
                "SELECT input_data, output_data FROM testcases WHERE level_id = $1",
                level_id
            )

        testcases = [dict(tc) for tc in testcase_rows]

        # ==========================================
        # 2. 呼叫判題核心
        # Judge Worker 執行期間不占 DB connection
        # ==========================================
        results = await asyncio.to_thread(
            run_c_code_with_testcases,
            req.code,
            testcases
        )

        status = 'correct' if results["status"] == "success" else 'error'

        result_type = results.get(
            "result_type",
            "accepted" if results["status"] == "success" else "system_error"
        )

        error_msg = results.get(
            "output",
            results.get("raw_error", "")
        )[:1000]

        # 保存 Judge 已經知道的結構化資訊，
        # 避免之後 AI 再從 error_message 重新解析。
        judge_data = {
            key: results.get(key)
            for key in (
                "failed_case",
                "input_data",
                "expected_output",
                "actual_output",
                "exit_code",
                "time"
            )
            if results.get(key) is not None
        }

        # ==========================================
        # 3. 紀錄提交
        # ==========================================
        async with pool.acquire() as conn:
            await conn.execute(
                """
                INSERT INTO submission_logs (
                    user_id,
                    level_id,
                    status,
                    result_type,
                    error_message,
                    code,
                    judge_data
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                """,
                uid,
                level_id,
                status,
                result_type,
                error_msg,
                req.code,
                json.dumps(judge_data, ensure_ascii=False)
            )

            # WebSocket 動態牆需要 username
            username = await conn.fetchval(
                "SELECT username FROM users WHERE user_id = $1",
                uid
            )

        # ==========================================
        # 4. WebSocket 廣播最新摘要與動態給所有管理員
        # 沒有管理員在線時不計算 Dashboard
        # ==========================================
        try:
            from api.websockets import manager

            if manager.admin_connections:
                from api.routes_admin import get_summary_dashboard_data
                latest_summary = await get_summary_dashboard_data()

                event_text = (
                    f"成功通關了關卡 {level_id} 🎉"
                    if results["status"] == "success"
                    else f"在關卡 {level_id} 發生了錯誤"
                )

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

                await manager.broadcast_admin(ws_data)

        except Exception as e:
            print(f"WS 推播動態牆失敗: {e}")

        # ==========================================
        # 5. 主動介入與成功通關處理
        # ==========================================
        is_proactive = False

        async with pool.acquire() as conn:
            # 2. 處理主動介入邏輯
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
                async with conn.transaction():
                    # 同一個玩家同時間只允許一個通關獎勵交易進行
                    await conn.fetchval(
                        "SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE",
                        uid
                    )

                    level_reward = await conn.fetchrow("""
                        SELECT petals, pass_crystal, repeat_pass_fertilizer 
                        FROM level 
                        WHERE level_id = $1
                    """, level_id)

                    reward_petals = level_reward['petals'] if level_reward and level_reward['petals'] else 0
                    reward_crystal = level_reward['pass_crystal'] if level_reward and level_reward['pass_crystal'] else 0
                    reward_repeat_fert = level_reward['repeat_pass_fertilizer'] if level_reward and level_reward['repeat_pass_fertilizer'] else 0

                    record = await conn.fetchrow("""
                        SELECT status, time_spent, pass_count
                        FROM user_level
                        WHERE user_id = $1 AND level_id = $2
                        FOR UPDATE
                    """, uid, level_id)

                    if not record:
                        await conn.execute(
                            "INSERT INTO user_level (user_id, level_id, status, time_spent, pass_count) VALUES ($1, $2, 'completed', $3, 1)",
                            uid, level_id, req.time_spent
                        )

                        await conn.execute("""
                            UPDATE users 
                            SET total_petals = COALESCE(total_petals, 0) + $1,
                                own_crystal = COALESCE(own_crystal, 0) + $2,
                                fertilizer = COALESCE(fertilizer, 0) + $3
                            WHERE user_id = $4
                        """, reward_petals, reward_crystal, reward_repeat_fert, uid)

                        results["rewards"] = {
                            "petals": reward_petals,
                            "crystals": reward_crystal,
                            "fertilizer": reward_repeat_fert,
                            "is_first_time": True
                        }

                    else:
                        current_pass_count = record.get('pass_count') or 0
                        new_pass_count = current_pass_count + 1
                        old_time = record.get('time_spent')

                        if old_time is None or req.time_spent < old_time:
                            await conn.execute(
                                "UPDATE user_level SET status = 'completed', time_spent = $1, pass_count = $2 WHERE user_id = $3 AND level_id = $4",
                                req.time_spent, new_pass_count, uid, level_id
                            )
                        else:
                            await conn.execute(
                                "UPDATE user_level SET status = 'completed', pass_count = $1 WHERE user_id = $2 AND level_id = $3",
                                new_pass_count, uid, level_id
                            )

                        if new_pass_count <= 3:
                            await conn.execute("""
                                UPDATE users 
                                SET fertilizer = COALESCE(fertilizer, 0) + $1
                                WHERE user_id = $2
                            """, reward_repeat_fert, uid)

                            results["rewards"] = {
                                "petals": 0,
                                "crystals": 0,
                                "fertilizer": reward_repeat_fert,
                                "is_first_time": False,
                                "pass_count": new_pass_count
                            }
                        else:
                            results["rewards"] = {
                                "petals": 0,
                                "crystals": 0,
                                "fertilizer": 0,
                                "is_first_time": False,
                                "pass_count": new_pass_count
                            }

        results["is_proactive"] = is_proactive
        return results

    except Exception as e:
        print(f"判題 API 錯誤: {e}")
        raise HTTPException(status_code=500, detail="判題服務暫時不可用")