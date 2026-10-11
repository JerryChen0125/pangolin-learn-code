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
async def purchase_items(
    request: Request,
    user_id: int = Depends(get_current_user)
):
    data = await request.json()
    items = data.get("items", [])

    if not isinstance(items, list) or not items:
        raise HTTPException(
            status_code=400,
            detail="請選擇要購買的商品"
        )

    # 商品 ID -> 購買數量
    quantities = {}

    for item in items:
        try:
            goods_id = int(item.get("id"))
            qty = int(item.get("qty"))
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=400,
                detail="商品資料格式錯誤"
            )

        # 不允許負數、0 或異常大量購買
        if goods_id <= 0 or qty <= 0 or qty > 999:
            raise HTTPException(
                status_code=400,
                detail="商品數量不正確"
            )

        quantities[goods_id] = (
            quantities.get(goods_id, 0) + qty
        )

        if quantities[goods_id] > 999:
            raise HTTPException(
                status_code=400,
                detail="單次購買數量過多"
            )

    pool = await db.get_async_db_connection()

    try:
        async with pool.acquire() as conn:
            async with conn.transaction():

                # 只相信資料庫中的商品名稱與價格
                goods_rows = await conn.fetch(
                    """
                    SELECT
                        goods_id,
                        good_name,
                        goods_price
                    FROM shop
                    WHERE goods_id = ANY($1::bigint[])
                    """,
                    list(quantities.keys())
                )

                # 有不存在的商品 ID
                if len(goods_rows) != len(quantities):
                    raise HTTPException(
                        status_code=400,
                        detail="包含不存在的商品"
                    )

                total_cost = 0
                fertilizer_qty = 0

                for goods in goods_rows:
                    price = goods["goods_price"]

                    if price is None or price < 0:
                        raise HTTPException(
                            status_code=500,
                            detail="商品價格設定錯誤"
                        )

                    qty = quantities[goods["goods_id"]]

                    total_cost += price * qty

                    # 商品效果也依資料庫名稱判斷
                    if "肥料" in goods["good_name"]:
                        fertilizer_qty += qty

                # 鎖住使用者資產，避免同時購買造成重複扣款問題
                user = await conn.fetchrow(
                    """
                    SELECT
                        own_crystal,
                        fertilizer
                    FROM users
                    WHERE user_id = $1
                    FOR UPDATE
                    """,
                    user_id
                )

                if not user:
                    raise HTTPException(
                        status_code=404,
                        detail="找不到使用者資料"
                    )

                if user["own_crystal"] < total_cost:
                    raise HTTPException(
                        status_code=400,
                        detail="礦石數不足"
                    )

                new_crystal = (
                    user["own_crystal"] - total_cost
                )

                new_fertilizer = (
                    (user["fertilizer"] or 0)
                    + fertilizer_qty
                )

                await conn.execute(
                    """
                    UPDATE users
                    SET
                        own_crystal = $1,
                        fertilizer = $2
                    WHERE user_id = $3
                    """,
                    new_crystal,
                    new_fertilizer,
                    user_id
                )

                return {
                    "success": True,
                    "total_cost": total_cost,
                    "new_petals": new_crystal,
                    "new_fertilizer": new_fertilizer
                }

    except HTTPException:
        raise

    except Exception as e:
        print(f"購買發生錯誤: {e}")
        raise HTTPException(
            status_code=500,
            detail="購買失敗，請稍後再試"
        )