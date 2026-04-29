import os
import psycopg2
import asyncpg
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

load_dotenv()

# 全域變數
CURRENT_LOGGED_IN_USER = None
VERIFICATION_CODE_EXPIRE_MINUTES = 10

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
async def get_async_db_connection():
    db_url = os.getenv("DATABASE_URL")
    
    # 防呆機制：確保網址是 postgresql:// 開頭 (asyncpg 的嚴格要求)
    if db_url and db_url.startswith("postgres://"):
        db_url = db_url.replace("postgres://", "postgresql://", 1)
        
    conn = await asyncpg.connect(db_url)
    return conn