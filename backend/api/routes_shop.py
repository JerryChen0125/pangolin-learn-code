import os
import asyncpg
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/api/shop")
async def get_shop_items():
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