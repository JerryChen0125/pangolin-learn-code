# backend/api/routes_admin.py
import asyncio
import datetime
from fastapi import APIRouter, HTTPException, Depends
import core.database as db
from api.dependencies import get_current_user

router = APIRouter(tags=["Admin"])

# Dashboard summary 同時間大量請求共用同一次計算
_summary_refresh_task = None
_summary_refresh_lock = asyncio.Lock()


# 權限驗證：確保只有 admin 可以存取
async def get_current_admin(user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    async with pool.acquire() as conn:
        # 強制轉為整數比對 user_id
        usertype = await conn.fetchval(
            "SELECT usertype FROM users WHERE user_id = $1",
            int(user_id)
        )
        if usertype != 'admin':
            raise HTTPException(status_code=403, detail="權限不足，拒絕存取")
    return int(user_id)


@router.get("/api/admin/tree-preview")
async def get_tree_preview_controls(admin_id: int = Depends(get_current_admin)):
    """Authorize the local visual preview. No progress or inventory is modified."""
    return {"stages": list(range(9)), "min_scale": 50, "max_scale": 160}


async def _calculate_summary_dashboard_data():
    """實際計算總覽摘要數據，供 Dashboard summary 共用"""
    pool = await db.get_async_db_connection()

    async with pool.acquire() as conn:
        query = """
        SELECT
            (SELECT COUNT(*) FROM users) as total_users,
            (SELECT COUNT(*) FROM users WHERE usertype = 'user') as player_count,
            (SELECT COUNT(*) FROM users WHERE usertype = 'admin') as admin_count,
            
            -- 新增人數：排除 admin
            (SELECT COUNT(*) FROM users WHERE usertype = 'user' AND created_at >= CURRENT_DATE AT TIME ZONE 'Asia/Taipei') as new_users_today,
            (SELECT COUNT(*) FROM users WHERE usertype = 'user' AND created_at >= (CURRENT_DATE - INTERVAL '7 days') AT TIME ZONE 'Asia/Taipei') as new_users_week,
            (SELECT COUNT(*) FROM users WHERE usertype = 'user' AND created_at >= (CURRENT_DATE - INTERVAL '30 days') AT TIME ZONE 'Asia/Taipei') as new_users_month,
            
            -- 活躍度 (登入)：從 submission_logs 判斷，並排除 admin
            (SELECT COUNT(DISTINCT s.user_id) FROM submission_logs s JOIN users u ON s.user_id = u.user_id WHERE u.usertype = 'user' AND s.created_at >= CURRENT_DATE AT TIME ZONE 'Asia/Taipei') as today_active,
            (SELECT COUNT(DISTINCT s.user_id) FROM submission_logs s JOIN users u ON s.user_id = u.user_id WHERE u.usertype = 'user' AND s.created_at >= (CURRENT_DATE - INTERVAL '7 days') AT TIME ZONE 'Asia/Taipei') as week_active,
            
            -- 改用 submission_logs 計算「有過提交紀錄的獨立 (玩家, 關卡) 數量」作為分母
            (SELECT COUNT(DISTINCT (user_id, level_id)) FROM submission_logs) as total_progress_levels,

            (SELECT COUNT(*) FROM level WHERE active = TRUE) as active_levels,
            (SELECT COUNT(*) FROM level WHERE active = FALSE) as inactive_levels,

            (SELECT COUNT(ul.*) FROM user_level ul JOIN users u ON ul.user_id = u.user_id WHERE ul.status = 'completed' AND u.usertype = 'user') as total_completed,
            (SELECT COALESCE(AVG(time_spent), 0)::FLOAT FROM user_level WHERE status = 'completed') as avg_pass_time,

            (SELECT COUNT(*) FROM submission_logs) as total_submissions,
            (SELECT COUNT(*) FROM submission_logs WHERE status = 'correct') as total_success_subs,

            (SELECT COUNT(*) FROM ai_chat) as chat_count,
            (SELECT COUNT(*) FROM ai_chat WHERE chat_at >= CURRENT_DATE AT TIME ZONE 'Asia/Taipei') as ai_chats_today,
            (SELECT COUNT(*) FROM ai_chat WHERE trigger_event = 'user_ask') as ai_manual,
            (SELECT COUNT(*) FROM api_token_logs WHERE feature_name = 'proactive_tutor') as ai_proactive,

            (SELECT COALESCE(SUM(token_use), 0)::INT FROM ai_chat) as chat_tokens,
            (SELECT COALESCE(SUM(total_tokens), 0)::INT FROM api_token_logs) as total_api_tokens,

            (SELECT COALESCE(SUM(total_petals), 0)::INT FROM users WHERE usertype = 'user') as petals_issued,
            (SELECT COALESCE(SUM(own_crystal), 0)::INT FROM users WHERE usertype = 'user') as petals_current,
            (SELECT COALESCE(SUM(fertilizer), 0)::INT FROM users WHERE usertype = 'user') as fert_current,
            (SELECT COALESCE(SUM(tree_growing), 0)::INT FROM users WHERE usertype = 'user') as fert_consumed
        """
        data = await conn.fetchrow(query)

        # 抓取 API Token 日誌的行為與模型統計
        api_logs = await conn.fetch("""
            SELECT
                stats.feature_name,
                stats.total_count,
                stats.today_count,
                latest.model
            FROM (
                SELECT
                    feature_name,
                    COUNT(*) as total_count,
                    SUM(
                        CASE
                            WHEN created_at >= CURRENT_DATE AT TIME ZONE 'Asia/Taipei'
                            THEN 1
                            ELSE 0
                        END
                    ) as today_count
                FROM api_token_logs
                GROUP BY feature_name
            ) stats
            LEFT JOIN LATERAL (
                SELECT model_used as model
                FROM api_token_logs
                WHERE feature_name = stats.feature_name
                ORDER BY created_at DESC
                LIMIT 1
            ) latest ON TRUE
        """)
        api_stats = {row['feature_name']: row for row in api_logs}

        # 抓取各個模型的 Token 消耗總和
        token_logs = await conn.fetch("""
            SELECT model_used, COALESCE(SUM(total_tokens), 0)::INT as tokens 
            FROM api_token_logs 
            GROUP BY model_used
        """)
        model_tokens = {row['model_used']: row['tokens'] for row in token_logs}

        chat_today_count = await conn.fetchval("""
            SELECT COUNT(*) FROM ai_chat 
            WHERE trigger_event = 'user_ask' 
            AND chat_at >= CURRENT_DATE AT TIME ZONE 'Asia/Taipei'
        """)

    # 以下只剩 Python 計算，不需要繼續占 DB connection
    player_count = data['player_count']
    
    # 一週以上未登入 = 總玩家數 - 近一週有活動的玩家數
    inactive_week_plus = max(0, player_count - data['week_active'])
    
    # 全站平均通過率：全站總通關次數 / (玩家總數 * 上架關卡總數)
    avg_pass_rate = 0
    if player_count > 0 and data['active_levels'] > 0:
        total_possible_completions = player_count * data['active_levels']
        avg_pass_rate = round((data['total_completed'] / total_possible_completions) * 100, 1)
        
    submit_success_rate = 0
    if data['total_submissions'] > 0:
        submit_success_rate = round((data['total_success_subs'] / data['total_submissions']) * 100, 1)

    total_tokens = data['total_api_tokens'] + data['chat_tokens']
    estimated_cost_twd = round((total_tokens / 1000000) * 15, 2)

    petals_consumed = max(0, data['petals_issued'] - data['petals_current'])
    fert_issued = data['fert_current'] + data['fert_consumed']

    # 產生 UI 需要的日期區間標籤 ( MM/DD 格式 )
    now = datetime.datetime.now()
    today_str = now.strftime("%m/%d")
    week_ago_str = (now - datetime.timedelta(days=7)).strftime("%m/%d")
    month_ago_str = (now - datetime.timedelta(days=30)).strftime("%m/%d")

    return {
        "totalUsers": data['total_users'],
        "adminCount": data['admin_count'],
        "totalTokens": total_tokens,
        "estimatedCostTwd": estimated_cost_twd,
        "todayActive": data['today_active'],
        "weekActive": data['week_active'],
        "totalSubmissions": data['total_submissions'],
        "overallCompletion": avg_pass_rate,
        "activeLevels": data['active_levels'],
        "chatCount": data['chat_count'],
        "aiStats": {
            "chat": {
                "total": data['ai_manual'],
                "today": chat_today_count or 0,
                "model": "gpt-5.4-mini"
            },
            "proactive": {
                "total": api_stats.get('proactive_tutor', {}).get('total_count', 0),
                "today": api_stats.get('proactive_tutor', {}).get('today_count', 0),
                "model": api_stats.get('proactive_tutor', {}).get('model') or 'gpt-5.4-mini'
            },
            "detect": {
                "total": api_stats.get('ai_detect', {}).get('total_count', 0),
                "today": api_stats.get('ai_detect', {}).get('today_count', 0),
                "model": api_stats.get('ai_detect', {}).get('model') or 'gpt-5.4-mini'
            },
            "scaffold": {
                "total": api_stats.get('scaffold_ask', {}).get('total_count', 0),
                "today": api_stats.get('scaffold_ask', {}).get('today_count', 0),
                "model": api_stats.get('scaffold_ask', {}).get('model') or 'gpt-5.4-mini'
            },
            "reflexion": {
                "total": api_stats.get('reflexion_loop', {}).get('total_count', 0),
                "today": api_stats.get('reflexion_loop', {}).get('today_count', 0),
                "model": api_stats.get('reflexion_loop', {}).get('model') or 'gpt-5.4-mini'
            },
            "timeline": {
                "total": api_stats.get('error_timeline', {}).get('total_count', 0),
                "today": api_stats.get('error_timeline', {}).get('today_count', 0),
                "model": api_stats.get('error_timeline', {}).get('model') or 'gpt-5.4-mini'
            }
        },
        "modelTokens": model_tokens,
        
        "playerCount": player_count,
        "newUsersToday": data['new_users_today'],
        "newUsersWeek": data['new_users_week'],
        "newUsersMonth": data['new_users_month'],
        
        "inactiveWeekPlus": inactive_week_plus,
        
        "avgPassRate": avg_pass_rate,
        "submitSuccessRate": submit_success_rate,
        "avgPassTime": round(data['avg_pass_time'], 1),
        "streakUsers": 0,
        
        "inactiveLevels": data['inactive_levels'],
        
        "aiChatsToday": data['ai_chats_today'],
        "aiProactive": data['ai_proactive'],
        "aiManual": data['ai_manual'],
        "token54Mini": model_tokens.get('gpt-5.4-mini', 0),
        "chatTokens": data['chat_tokens'],
        
        "petalsIssued": data['petals_issued'],
        "petalsConsumed": petals_consumed,
        "fertIssued": fert_issued,
        "fertConsumed": data['fert_consumed'],

        "lblToday": today_str,
        "lblWeek": f"{week_ago_str} ~ {today_str}",
        "lblMonth": f"{month_ago_str} ~ {today_str}"
    }


async def get_summary_dashboard_data():
    """短時間大量 summary 請求共用同一次計算"""
    global _summary_refresh_task

    async with _summary_refresh_lock:
        if _summary_refresh_task is None or _summary_refresh_task.done():
            async def refresh():
                # 等待 0.2 秒，把同一波大量 Judge 合併成一次統計
                await asyncio.sleep(0.2)
                return await _calculate_summary_dashboard_data()

            _summary_refresh_task = asyncio.create_task(refresh())

        task = _summary_refresh_task

    return await task


async def get_full_dashboard_data():
    """計算所有圖表與清單的完整資料"""

    # 先取得 summary，不先占用完整 Dashboard 自己的 connection
    summary_data = await get_summary_dashboard_data()

    pool = await db.get_async_db_connection()
    async with pool.acquire() as conn:
        current_year = datetime.datetime.now().year
        trend_tokens = [0] * 12
        trend_subs = [0] * 12
        trend_chats = [0] * 12
        
        sub_trend = await conn.fetch(
            f"SELECT EXTRACT(MONTH FROM created_at) as m, COUNT(*) as c FROM submission_logs WHERE EXTRACT(YEAR FROM created_at) = {current_year} GROUP BY m"
        )
        for row in sub_trend:
            trend_subs[int(row['m']) - 1] = row['c']
            
        chat_trend = await conn.fetch(
            f"SELECT EXTRACT(MONTH FROM chat_at) as m, COUNT(*) as c FROM ai_chat WHERE EXTRACT(YEAR FROM chat_at) = {current_year} GROUP BY m"
        )
        for row in chat_trend:
            trend_chats[int(row['m']) - 1] = row['c']
            
        # 加上 ::INT 強制轉型
        token_trend_api = await conn.fetch(
            f"SELECT EXTRACT(MONTH FROM created_at) as m, SUM(total_tokens)::INT as c FROM api_token_logs WHERE EXTRACT(YEAR FROM created_at) = {current_year} GROUP BY m"
        )
        token_trend_chat = await conn.fetch(
            f"SELECT EXTRACT(MONTH FROM chat_at) as m, SUM(token_use)::INT as c FROM ai_chat WHERE EXTRACT(YEAR FROM chat_at) = {current_year} GROUP BY m"
        )

        for row in token_trend_api:
            trend_tokens[int(row['m']) - 1] += row['c']

        for row in token_trend_chat:
            trend_tokens[int(row['m']) - 1] += row['c']

        levels_data = []

        # 在 SELECT 中加入 l.level_id
        levels_query = """
            WITH user_progress AS (
                -- 找出每位玩家目前最高通關紀錄 (未通關任何關卡則為 0)
                SELECT u.user_id, COALESCE(MAX(ul.level_id), 0) as max_comp
                FROM users u
                LEFT JOIN user_level ul ON u.user_id = ul.user_id AND ul.status = 'completed'
                WHERE u.usertype = 'user'
                GROUP BY u.user_id
            ),
            user_level_tokens AS (
                -- 合併聊天室與各項 AI 功能的 Token 消耗
                SELECT user_id, level_id, SUM(tokens)::INT as total_tokens
                FROM (
                    SELECT user_id, level_id, token_use as tokens FROM ai_chat
                    UNION ALL
                    SELECT user_id, level_id, total_tokens as tokens FROM api_token_logs
                ) t
                GROUP BY user_id, level_id
            ),
            user_level_subs AS (
                -- 統計每位玩家在各關卡的總提交次數
                SELECT user_id, level_id, COUNT(submission_id) as sub_count
                FROM submission_logs
                GROUP BY user_id, level_id
            )
            SELECT 
                l.level_id,
                l.title as name, 
                l.difficulty,
                
                -- 全站總玩家人數 (分母)
                (SELECT COUNT(*) FROM users WHERE usertype = 'user') as total_players,
                
                -- 抵達該關卡人數 (最高通關進度 + 1 >= 當前關卡)
                (SELECT COUNT(*) FROM user_progress WHERE max_comp + 1 >= l.level_id) as reached_players,
                
                -- 當前進度卡在此關的人數 (最高通關進度 + 1 == 當前關卡)
                (SELECT COUNT(*) FROM user_progress WHERE max_comp + 1 = l.level_id) as current_players,
                
                -- 基本提交數據
                (SELECT COUNT(s.submission_id) FROM submission_logs s WHERE s.level_id = l.level_id) as submissions,
                
                -- 通過人數
                (SELECT COUNT(*) FROM user_level ul WHERE ul.level_id = l.level_id AND ul.status = 'completed') as pass_count,
                
                -- 最快玩家與時間
                (SELECT u.username FROM user_level ul JOIN users u ON ul.user_id = u.user_id 
                 WHERE ul.level_id = l.level_id AND ul.status = 'completed' AND ul.time_spent IS NOT NULL 
                 ORDER BY ul.time_spent ASC LIMIT 1) as fastest_player,
                (SELECT ul.time_spent FROM user_level ul 
                 WHERE ul.level_id = l.level_id AND ul.status = 'completed' AND ul.time_spent IS NOT NULL 
                 ORDER BY ul.time_spent ASC LIMIT 1) as fastest_time,
                 
                -- 最慢玩家與時間
                (SELECT u.username FROM user_level ul JOIN users u ON ul.user_id = u.user_id 
                 WHERE ul.level_id = l.level_id AND ul.status = 'completed' AND ul.time_spent IS NOT NULL 
                 ORDER BY ul.time_spent DESC LIMIT 1) as slowest_player,
                (SELECT ul.time_spent FROM user_level ul 
                 WHERE ul.level_id = l.level_id AND ul.status = 'completed' AND ul.time_spent IS NOT NULL 
                 ORDER BY ul.time_spent DESC LIMIT 1) as slowest_time,

                -- 提交次數最多玩家
                (SELECT u.username FROM user_level_subs uls JOIN users u ON uls.user_id = u.user_id 
                 WHERE uls.level_id = l.level_id ORDER BY uls.sub_count DESC LIMIT 1) as max_sub_player,
                (SELECT sub_count FROM user_level_subs uls 
                 WHERE uls.level_id = l.level_id ORDER BY uls.sub_count DESC LIMIT 1) as max_sub_val,

                -- 提交次數最少玩家 (有提交的人之中)
                (SELECT u.username FROM user_level_subs uls JOIN users u ON uls.user_id = u.user_id 
                 WHERE uls.level_id = l.level_id ORDER BY uls.sub_count ASC LIMIT 1) as min_sub_player,
                (SELECT sub_count FROM user_level_subs uls 
                 WHERE uls.level_id = l.level_id ORDER BY uls.sub_count ASC LIMIT 1) as min_sub_val,
                 
                -- 消耗最多 Token 的玩家 (從合併後的 CTE 統計)
                (SELECT u.username FROM user_level_tokens ult JOIN users u ON ult.user_id = u.user_id 
                 WHERE ult.level_id = l.level_id ORDER BY ult.total_tokens DESC LIMIT 1) as max_token_player,
                (SELECT total_tokens FROM user_level_tokens ult 
                 WHERE ult.level_id = l.level_id ORDER BY ult.total_tokens DESC LIMIT 1) as max_token_val,
                
                -- 消耗最少 Token 的玩家
                (SELECT u.username FROM user_level_tokens ult JOIN users u ON ult.user_id = u.user_id 
                 WHERE ult.level_id = l.level_id ORDER BY ult.total_tokens ASC LIMIT 1) as min_token_player,
                (SELECT total_tokens FROM user_level_tokens ult 
                 WHERE ult.level_id = l.level_id ORDER BY ult.total_tokens ASC LIMIT 1) as min_token_val,
                
                -- 各 AI 功能觸發次數
                (SELECT COUNT(*) FROM ai_chat ac WHERE ac.level_id = l.level_id AND ac.trigger_event = 'user_ask') as ai_ask_count,
                (SELECT COUNT(*) FROM api_token_logs WHERE level_id = l.level_id AND feature_name = 'proactive_tutor') as ai_proactive_count,
                (SELECT COUNT(*) FROM api_token_logs WHERE level_id = l.level_id AND feature_name = 'ai_detect') as ai_detect_count,
                (SELECT COUNT(*) FROM api_token_logs WHERE level_id = l.level_id AND feature_name = 'scaffold_ask') as ai_scaffold_count,
                (SELECT COUNT(*) FROM api_token_logs WHERE level_id = l.level_id AND feature_name = 'reflexion_loop') as ai_reflexion_count

            FROM level l
            WHERE l.active = TRUE
        """

        level_rows = await conn.fetch(levels_query)
        
        for row in level_rows:
            subs = row['submissions'] or 0
            total_p = row['total_players'] or 0
            pass_c = row['pass_count'] or 0
            reached_p = row['reached_players'] or 0
            
            pass_rate = round((pass_c / total_p * 100), 1) if total_p > 0 else 0
            fail_c = total_p - pass_c if total_p > 0 else 0
            
            # 平均提交改以「抵達該關卡人數」為分母
            avg_subs = round(subs / reached_p, 1) if reached_p > 0 else 0
            
            levels_data.append({
                "id": row['level_id'],
                "name": row['name'],
                "difficulty": row['difficulty'] or 'easy',
                "passRate": pass_rate,
                "submissions": subs,
                "passCount": pass_c,
                "failCount": fail_c,
                "currentPlayers": row['current_players'] or 0,
                "reachedPlayers": reached_p,
                "avgSubmissions": avg_subs,
                "fastestPlayer": row['fastest_player'] or '-',
                "fastestTime": row['fastest_time'] or 0,
                "slowestPlayer": row['slowest_player'] or '-',
                "slowestTime": row['slowest_time'] or 0,
                "maxSubPlayer": row['max_sub_player'] or '-',
                "maxSubVal": row['max_sub_val'] or 0,
                "minSubPlayer": row['min_sub_player'] or '-',
                "minSubVal": row['min_sub_val'] or 0,
                "maxTokenPlayer": row['max_token_player'] or '-',
                "maxTokenVal": row['max_token_val'] or 0,
                "minTokenPlayer": row['min_token_player'] or '-',
                "minTokenVal": row['min_token_val'] or 0,
                "aiAskCount": row['ai_ask_count'] or 0,
                "aiProactiveCount": row['ai_proactive_count'] or 0,
                "aiDetectCount": row['ai_detect_count'] or 0,
                "aiScaffoldCount": row['ai_scaffold_count'] or 0,
                "aiReflexionCount": row['ai_reflexion_count'] or 0
            })
            
        difficulty_dist = [
            {"label": "Easy", "value": sum(1 for l in levels_data if l['difficulty'] == 'easy'), "color": "#c7eadc"},
            {"label": "Medium", "value": sum(1 for l in levels_data if l['difficulty'] == 'medium'), "color": "#d7e8fb"},
            {"label": "Hard", "value": sum(1 for l in levels_data if l['difficulty'] == 'hard'), "color": "#f9d9b8"}
        ]

        players_data = []

        # 替換為進階玩家數據 SQL 查詢
        players_query = """
            SELECT 
                u.user_id,
                u.username as name,
                u.created_at AT TIME ZONE 'Asia/Taipei' as created_at,
                u.total_petals,
                u.own_crystal,
                u.fertilizer,
                (SELECT COUNT(*) FROM user_level ul WHERE ul.user_id = u.user_id AND ul.status = 'completed') as completed,
                (SELECT COUNT(*) FROM submission_logs WHERE user_id = u.user_id) as total_submissions,
                (SELECT COUNT(*) FROM submission_logs WHERE user_id = u.user_id AND status = 'error') as error_submissions,
                (SELECT COUNT(*) FROM submission_logs WHERE user_id = u.user_id AND status = 'correct') as correct_submissions,
                (SELECT COALESCE(SUM(total_tokens), 0)::INT FROM api_token_logs WHERE user_id = u.user_id) +
                (SELECT COALESCE(SUM(token_use), 0)::INT FROM ai_chat WHERE user_id = u.user_id) as tokens,
                (SELECT MAX(created_at) AT TIME ZONE 'Asia/Taipei' FROM submission_logs WHERE user_id = u.user_id) as last_active,
                (SELECT COUNT(*) FROM ai_chat WHERE user_id = u.user_id AND trigger_event = 'user_ask' AND role = 'user') as ai_ask_count,
                (SELECT COUNT(*) FROM ai_chat WHERE user_id = u.user_id) as chat_count,
                (SELECT MAX(chat_at) AT TIME ZONE 'Asia/Taipei' FROM ai_chat WHERE user_id = u.user_id) as last_chat_at
            FROM users u
            WHERE u.usertype = 'user'
        """

        player_rows = await conn.fetch(players_query)

        for row in player_rows:
            last_active_str = row['last_active'].strftime("%Y-%m-%d %H:%M") if row['last_active'] else "尚未活動"
            last_chat_str = row['last_chat_at'].strftime("%Y-%m-%d %H:%M") if row['last_chat_at'] else "尚無對話"
            created_str = row['created_at'].strftime("%Y-%m-%d") if row['created_at'] else "-"
            total_subs = row['total_submissions']
            error_rate = round((row['error_submissions'] / total_subs * 100), 1) if total_subs > 0 else 0
            correct_rate = round((row['correct_submissions'] / total_subs * 100), 1) if total_subs > 0 else 0
                        
            players_data.append({
                "user_id": row['user_id'],
                "name": row['name'],
                "tokens": row['tokens'],
                "completed": row['completed'],
                "petals": row['total_petals'] or 0,
                "crystals": row['own_crystal'] or 0,
                "fertilizer": row['fertilizer'] or 0,
                "totalSubmissions": total_subs,
                "errorRate": error_rate,
                "aiAskCount": row['ai_ask_count'],
                "lastActive": last_active_str,
                "joinDate": created_str,
                "correctSubmissions": row['correct_submissions'],
                "correctRate": correct_rate,
                "chatCount": row['chat_count'],
                "lastChatAt": last_chat_str
            })

    return {
        "summary": summary_data,
        "trend": {
            "tokens": trend_tokens,
            "submissions": trend_subs,
            "aiChats": trend_chats,
            "labels": ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"]
        },
        "difficulty": difficulty_dist,
        "levels": levels_data,
        "players": players_data
    }


@router.get("/api/admin/dashboard")
async def get_admin_dashboard_data(admin_id: int = Depends(get_current_admin)):
    """保留 HTTP 端點作為相容或未來備用"""
    try:
        return await get_full_dashboard_data()
    except Exception as e:
        print(f"後台數據載入失敗: {e}")
        raise HTTPException(status_code=500, detail="伺服器錯誤")


@router.get("/api/admin/player/{target_user_id}/chats")
async def get_player_chats(target_user_id: int, admin_id: int = Depends(get_current_admin)):
    """管理員專用：調閱指定玩家的所有對話紀錄"""
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            query = """
                SELECT 
                    c.level_id, 
                    c.role, 
                    c.message,
                    c.chat_at AT TIME ZONE 'Asia/Taipei' as chat_time,
                    l.title as level_title,
                    c.code_snapshot,
                    c.ai_seen_code,
                    c.ai_seen_error
                FROM ai_chat c
                LEFT JOIN level l ON c.level_id = l.level_id
                WHERE c.user_id = $1
                ORDER BY c.chat_at ASC, c.ai_chat_id ASC
            """

            rows = await conn.fetch(query, target_user_id)
            
            chats = []
            for r in rows:
                chats.append({
                    "level_id": r["level_id"],
                    "level_title": r["level_title"] or f"關卡 {r['level_id']}",
                    "role": r["role"],
                    "message": r["message"],
                    "time": r["chat_time"].strftime("%Y-%m-%d %H:%M:%S") if r["chat_time"] else "",
                    "code_snapshot": r["code_snapshot"],
                    "ai_seen_code": r["ai_seen_code"],
                    "ai_seen_error": r["ai_seen_error"]
                })

            return {"success": True, "chats": chats}

    except Exception as e:
        print(f"取得玩家對話紀錄失敗: {e}")
        return {"success": False, "error": "讀取失敗"}
