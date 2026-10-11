import os
import asyncpg
from fastapi import APIRouter, HTTPException, Cookie, Request, Depends
from typing import Optional
import core.database as db
from api.dependencies import get_current_user, get_session_identity

router = APIRouter()

@router.get("/api/shop")
async def get_shop_items(user_id: int = Depends(get_current_user)):
    #  修改：取得連線池
    pool = await db.get_async_db_connection()

    try:
        #  修改：使用連線池借用機制
        async with pool.acquire() as conn:
            query = "SELECT goods_id, good_name, goods_price, goods_info FROM shop ORDER BY goods_id ASC;"
            rows = await conn.fetch(query)

        items_data = []
        for row in rows:
            items_data.append({
                "id": row["goods_id"],
                "name": row["good_name"],
                "price": row["goods_price"],
                "desc": row["goods_info"]
            })

        return {"items": items_data}
    except Exception as e:
        print(f"Shop API 查詢發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/api/leaderboard")
async def get_leaderboard(
    request: Request,
    limit: int = 50
):
    session_token = request.cookies.get("session_id")
    identity = await get_session_identity(session_token)

    user_id = identity["user_id"] if identity else None

    pool = await db.get_async_db_connection()

    try:
        #  修改：使用連線池借用機制
        async with pool.acquire() as conn:
            # 透過 CTE 計算排名 (RANK) 與通關總數 (COUNT(ul.level_id))
            query = """
                WITH RankedUsers AS (
                    SELECT u.user_id, u.username, u.total_petals,
                           COUNT(ul.level_id) AS completed_levels,
                           RANK() OVER (ORDER BY u.total_petals DESC, u.user_id ASC) as rank
                    FROM users u
                    LEFT JOIN user_level ul ON u.user_id = ul.user_id AND ul.status = 'completed'
                    WHERE u.total_petals IS NOT NULL AND u.usertype = 'user'
                    GROUP BY u.user_id, u.username, u.total_petals
                )
                SELECT * FROM RankedUsers ORDER BY rank ASC LIMIT $1;
            """
            rows = await conn.fetch(query, limit)

            rankings_data = []
            for row in rows:
                rankings_data.append({
                    "rank": row["rank"],
                    "username": row["username"] or "無名英雄",
                    "score": row["total_petals"],
                    "completed_levels": row["completed_levels"] # 新增通關數回傳
                })

            current_user_data = None
            if user_id:
                user_query = """
                    WITH RankedUsers AS (
                        SELECT u.user_id, u.username, u.total_petals,
                               COUNT(ul.level_id) AS completed_levels,
                               RANK() OVER (ORDER BY u.total_petals DESC, u.user_id ASC) as rank
                        FROM users u
                        LEFT JOIN user_level ul ON u.user_id = ul.user_id AND ul.status = 'completed'
                        WHERE u.total_petals IS NOT NULL AND u.usertype = 'user'
                        GROUP BY u.user_id, u.username, u.total_petals
                    )
                    SELECT * FROM RankedUsers WHERE user_id = $1;
                """
                user_row = await conn.fetchrow(
                    user_query,
                    user_id
                )
                if user_row:
                    current_user_data = {
                        "rank": user_row["rank"],
                        "username": user_row["username"] or "無名英雄",
                        "score": user_row["total_petals"],
                        "completed_levels": user_row["completed_levels"]
                    }

        return {"rankings": rankings_data, "current_user": current_user_data}
    except Exception as e:
        print(f"Leaderboard API 查詢發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/api/shop/purchase")
async def purchase_items(request: Request, user_id: int = Depends(get_current_user)):
    data = await request.json()
    total_cost = data.get("total_cost", 0)
    items = data.get("items", [])
    
    # 計算購買了多少肥料
    fertilizer_qty = sum(item['qty'] for item in items if "肥料" in item['name'])

    uid = user_id
    
    #  修改：取得連線池
    pool = await db.get_async_db_connection()
    try:
        #  修改：使用連線池借用機制
        async with pool.acquire() as conn:
            # 獲取目前使用者的礦石與肥料數
            user = await conn.fetchrow("SELECT own_crystal, fertilizer FROM users WHERE user_id = $1;", uid)
            if not user:
                raise HTTPException(status_code=404, detail="找不到使用者資料")
                
            if user["own_crystal"] < total_cost:
                raise HTTPException(status_code=400, detail="礦石數不足")
                
            new_petals = user["own_crystal"] - total_cost
            new_fertilizer = (user["fertilizer"] or 0) + fertilizer_qty
            
            # 更新資料庫中的礦石與肥料
            await conn.execute(
                "UPDATE users SET own_crystal = $1, fertilizer = $2 WHERE user_id = $3;",
                new_petals, new_fertilizer, uid
            )
            return {"success": True, "new_petals": new_petals, "new_fertilizer": new_fertilizer}
    except HTTPException:
        raise
    except Exception as e:
        print(f"購買發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="購買失敗，請稍後再試")