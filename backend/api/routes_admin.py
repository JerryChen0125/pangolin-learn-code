# backend/api/routes_admin.py
import datetime
from fastapi import APIRouter, HTTPException, Depends
import core.database as db
from api.dependencies import get_current_user

router = APIRouter(tags=["Admin"])

# 權限驗證：確保只有 admin 可以存取
async def get_current_admin(user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    async with pool.acquire() as conn:
        # 強制轉為整數比對 user_id
        usertype = await conn.fetchval("SELECT usertype FROM users WHERE user_id = $1", int(user_id))
        if usertype != 'admin':
            raise HTTPException(status_code=403, detail="權限不足，拒絕存取")
    return int(user_id)

async def get_summary_dashboard_data():
    """只計算總覽摘要數據，供 WebSocket 輕量級即時更新使用"""
    pool = await db.get_async_db_connection()
    async with pool.acquire() as conn:
        total_users = await conn.fetchval("SELECT COUNT(*) FROM users")
        admin_count = await conn.fetchval("SELECT COUNT(*) FROM users WHERE usertype = 'admin'")
        active_levels = await conn.fetchval("SELECT COUNT(*) FROM level WHERE active = TRUE")
        total_submissions = await conn.fetchval("SELECT COUNT(*) FROM submission_logs")
        chat_count = await conn.fetchval("SELECT COUNT(*) FROM ai_chat")
        
        # 🌟 加上 ::INT 強制轉型
        api_tokens = await conn.fetchval("SELECT COALESCE(SUM(total_tokens), 0)::INT FROM api_token_logs")
        chat_tokens = await conn.fetchval("SELECT COALESCE(SUM(token_use), 0)::INT FROM ai_chat")
        total_tokens = api_tokens + chat_tokens

        estimated_cost_twd = round((total_tokens / 1000000) * 15, 2)
        
        today_active = await conn.fetchval("""
            SELECT COUNT(DISTINCT user_id) 
            FROM submission_logs 
            WHERE created_at >= CURRENT_DATE AT TIME ZONE 'Asia/Taipei'
        """)
        
        week_active = await conn.fetchval("""
            SELECT COUNT(DISTINCT user_id) 
            FROM submission_logs 
            WHERE created_at >= (CURRENT_DATE - INTERVAL '7 days') AT TIME ZONE 'Asia/Taipei'
        """)
        
        completed_records = await conn.fetchval("SELECT COUNT(*) FROM user_level WHERE status = 'completed'")
        student_count = total_users - admin_count
        overall_completion = 0
        if student_count > 0 and active_levels > 0:
            overall_completion = round((completed_records / (student_count * active_levels)) * 100, 1)

        return {
            "totalUsers": total_users,
            "adminCount": admin_count,
            "totalTokens": total_tokens,
            "estimatedCostTwd": estimated_cost_twd, 
            "todayActive": today_active,
            "weekActive": week_active,
            "totalSubmissions": total_submissions,
            "overallCompletion": overall_completion,
            "activeLevels": active_levels,
            "chatCount": chat_count,
            "aiTokenCount": chat_tokens
        }

async def get_full_dashboard_data():
    """計算所有圖表與清單的完整資料"""
    pool = await db.get_async_db_connection()
    async with pool.acquire() as conn:
        summary_data = await get_summary_dashboard_data()

        current_year = datetime.datetime.now().year
        trend_tokens = [0] * 12
        trend_subs = [0] * 12
        trend_chats = [0] * 12
        
        sub_trend = await conn.fetch(f"SELECT EXTRACT(MONTH FROM created_at) as m, COUNT(*) as c FROM submission_logs WHERE EXTRACT(YEAR FROM created_at) = {current_year} GROUP BY m")
        for row in sub_trend: trend_subs[int(row['m'])-1] = row['c']
            
        chat_trend = await conn.fetch(f"SELECT EXTRACT(MONTH FROM chat_at) as m, COUNT(*) as c FROM ai_chat WHERE EXTRACT(YEAR FROM chat_at) = {current_year} GROUP BY m")
        for row in chat_trend: trend_chats[int(row['m'])-1] = row['c']
            
        # 🌟 加上 ::INT 強制轉型
        token_trend_api = await conn.fetch(f"SELECT EXTRACT(MONTH FROM created_at) as m, SUM(total_tokens)::INT as c FROM api_token_logs WHERE EXTRACT(YEAR FROM created_at) = {current_year} GROUP BY m")
        token_trend_chat = await conn.fetch(f"SELECT EXTRACT(MONTH FROM chat_at) as m, SUM(token_use)::INT as c FROM ai_chat WHERE EXTRACT(YEAR FROM chat_at) = {current_year} GROUP BY m")
        for row in token_trend_api: trend_tokens[int(row['m'])-1] += row['c']
        for row in token_trend_chat: trend_tokens[int(row['m'])-1] += row['c']

        levels_data = []
        # 🌟 加上 ::INT 強制轉型
        levels_query = """
            SELECT 
                l.title as name, 
                l.difficulty,
                COUNT(s.submission_id) as submissions,
                SUM(CASE WHEN s.status = 'success' THEN 1 ELSE 0 END)::INT as success_count
            FROM level l
            LEFT JOIN submission_logs s ON l.level_id = s.level_id
            WHERE l.active = TRUE
            GROUP BY l.level_id, l.title, l.difficulty
        """
        level_rows = await conn.fetch(levels_query)
        
        for row in level_rows:
            subs = row['submissions']
            pass_rate = round((row['success_count'] / subs * 100), 1) if subs > 0 else 0
            levels_data.append({
                "name": row['name'],
                "difficulty": row['difficulty'] or 'easy',
                "passRate": pass_rate,
                "avgToken": 0, 
                "submissions": subs
            })
            
        difficulty_dist = [
            {"label": "Easy", "value": sum(1 for l in levels_data if l['difficulty'] == 'easy'), "color": "#c7eadc"},
            {"label": "Medium", "value": sum(1 for l in levels_data if l['difficulty'] == 'medium'), "color": "#d7e8fb"},
            {"label": "Hard", "value": sum(1 for l in levels_data if l['difficulty'] == 'hard'), "color": "#f9d9b8"}
        ]

        players_data = []
        # 🌟 加上 ::INT 強制轉型
        players_query = """
            SELECT 
                u.user_id,
                u.username as name,
                (SELECT COUNT(*) FROM user_level ul WHERE ul.user_id = u.user_id AND ul.status = 'completed') as completed,
                (SELECT COALESCE(SUM(total_tokens), 0)::INT FROM api_token_logs WHERE user_id = u.user_id) +
                (SELECT COALESCE(SUM(token_use), 0)::INT FROM ai_chat WHERE user_id = u.user_id) as tokens
            FROM users u
            WHERE u.usertype = 'user'
        """
        player_rows = await conn.fetch(players_query)
        for row in player_rows:
            players_data.append({
                "name": row['name'],
                "tokens": row['tokens'],
                "completed": row['completed'],
                "status": "活躍", 
                "favorite": "-",  
                "streak": 0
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