import os
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

load_dotenv()

# 全域變數
CURRENT_LOGGED_IN_USER = 1
VERIFICATION_CODE_EXPIRE_MINUTES = 10

def get_db_connection():
    conn = psycopg2.connect(
        os.getenv("DATABASE_URL"),
        cursor_factory=RealDictCursor 
    )
    return conn