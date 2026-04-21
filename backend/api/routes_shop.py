import os
import asyncpg
from fastapi import APIRouter, HTTPException, Cookie, Request, Depends
from typing import Optional
import core.database as db
from api.dependencies import get_current_user

router = APIRouter()

@router.get("/api/shop")
async def get_shop_items(user_id: int = Depends(get_current_user)):
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        conn = await asyncpg.connect(db_url)
        query = "SELECT goods_id, good_name, goods_price, goods_info FROM shop ORDER BY goods_id ASC;"
        rows = await conn.fetch(query)
        await conn.close()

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
async def get_leaderboard(limit: int = 50):
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        conn = await asyncpg.connect(db_url)
        query = """
            SELECT username, total_petals 
            FROM users 
            WHERE total_petals IS NOT NULL
            ORDER BY total_petals DESC 
            LIMIT $1;
        """
        rows = await conn.fetch(query, limit)
        await conn.close()

        rankings_data = []
        for index, row in enumerate(rows):
            rankings_data.append({
                "rank": index + 1,
                "username": row["username"] or "無名英雄",
                "score": row["total_petals"]
            })

        return {"rankings": rankings_data}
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

    db_url = os.getenv("DATABASE_URL")
    uid = user_id
    
    try:
        conn = await asyncpg.connect(db_url)
        # 獲取目前使用者的礦石與肥料數
        user = await conn.fetchrow("SELECT own_crystal, fertilizer FROM users WHERE user_id = $1;", uid)
        if not user:
            await conn.close()
            raise HTTPException(status_code=404, detail="找不到使用者資料")
            
        if user["own_crystal"] < total_cost:
            await conn.close()
            raise HTTPException(status_code=400, detail="礦石數不足")
            
        new_petals = user["own_crystal"] - total_cost
        new_fertilizer = (user["fertilizer"] or 0) + fertilizer_qty
        
        # 更新資料庫中的礦石與肥料
        await conn.execute(
            "UPDATE users SET own_crystal = $1, fertilizer = $2 WHERE user_id = $3;",
            new_petals, new_fertilizer, uid
        )
        await conn.close()
        return {"success": True, "new_petals": new_petals, "new_fertilizer": new_fertilizer}
    except HTTPException:
        raise
    except Exception as e:
        print(f"購買發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="購買失敗，請稍後再試")