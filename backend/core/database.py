import os
import psycopg2
import asyncpg
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

load_dotenv()

# 全域變數
CURRENT_LOGGED_IN_USER = None
VERIFICATION_CODE_EXPIRE_MINUTES = 10

# 🌟 新增：非同步連線池全域變數
async_pool = None

# ==========================================
# 1. 同步連線引擎 (給一般 API 路由使用)
# ==========================================
def get_db_connection():
    conn = psycopg2.connect(
        os.getenv("DATABASE_URL"),
        cursor_factory=RealDictCursor 
    )
    return conn

# ==========================================
# 2. 非同步連線引擎 (給背景大腦、WebSocket 使用)
# ==========================================

# 🌟 新增：初始化連線池的函式
async def init_async_pool():
    global async_pool
    db_url = os.getenv("DATABASE_URL")
    
    # 防呆機制：確保網址是 postgresql:// 開頭
    if db_url and db_url.startswith("postgres://"):
        db_url = db_url.replace("postgres://", "postgresql://", 1)
        
    if async_pool is None:
        # 🌟 建立池子：保持 5 條連線，最高擴張到 20 條 [cite: 109, 110]
        async_pool = await asyncpg.create_pool(
            dsn=db_url,
            min_size=5,
            max_size=20,
            command_timeout=60
        )
        print("✅ 資料庫非同步連線池 (asyncpg pool) 初始化完成")

# 🌟 新增：關閉連線池的函式
async def close_async_pool():
    global async_pool
    if async_pool:
        await async_pool.close()
        print("🔌 資料庫非同步連線池已安全關閉")

async def get_async_db_connection():
    # 🌟 修改：現在直接回傳整個 pool 物件，讓外部使用 async with pool.acquire()
    if async_pool is None:
        await init_async_pool()
    return async_pool