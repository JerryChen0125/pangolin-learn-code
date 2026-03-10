import os
import asyncpg  # 🌟 新增：用於非同步連線 PostgreSQL
# backend/main.py
import os
import psycopg2
from psycopg2.extras import RealDictCursor
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import AsyncOpenAI  # 🌟 改用非同步客戶端
from judge import run_c_code

from openai import AsyncOpenAI
from judge import run_c_code, run_c_code_with_testcases  # 統一把判題引擎在這裡匯入

# ==========================================
# 1. 系統與環境設定
# ==========================================
load_dotenv()

app = FastAPI()

# CORS 設定 (允許前端跨域連線)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 初始化非同步 AI 大腦
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# ==========================================
# 2. 資料庫連線與資料模型設定
# ==========================================
def get_db_connection():
    # 從 .env 讀取 DATABASE_URL，並設定回傳格式為字典
    conn = psycopg2.connect(
        os.getenv("DATABASE_URL"),
        cursor_factory=RealDictCursor 
    )
    return conn

# 前端傳來的 JSON 格式定義 (Pydantic Models)
class JudgeRequest(BaseModel):
    code: str

class ChatRequest(BaseModel):
    message: str

# ==========================================
# 3. API 路由 (Routes)
# ==========================================

# --- AI 小狗助教聊天室 ---
@app.post("/api/chat")
async def chat_with_ai(req: ChatRequest):
    try:
        # 使用 await 調用，不會卡住 FastAPI 的 Event Loop
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[
                {"role": "system", "content": "你是一位名叫「小狗助教」的 C 語言導師。請用繁體中文引導學生思考，不要直接給答案。汪！"},
                {"role": "user", "content": req.message}
            ],
            temperature=0.7
        )
        return {"reply": response.choices[0].message.content}
    except Exception as e:
        # 這裡會印出真正的報錯原因到 Docker 日誌裡
        print(f"AI Error Trace: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    

# 🌟 真實連線版 /api/levels 路由
@app.get("/api/levels")
async def get_levels():
    # 1. 抓取 docker-compose 傳進來的資料庫連線字串
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        # 2. 連線到 PostgreSQL
        conn = await asyncpg.connect(db_url)

        # 3. 執行 SQL 查詢
        # 這裡用 LEFT JOIN 把關卡表 (level) 和通關紀錄表 (user_level) 結合
        # 暫時寫死 user_id = 1 來測試，之後有做登入功能再換成動態變數
        query = """
            SELECT 
                l.level_id, 
                l.title, 
                l.petals, 
                ul.status AS db_status, 
                ul.completed_at
            FROM level l
            LEFT JOIN user_level ul ON l.level_id = ul.level_id AND ul.user_id = 1
            ORDER BY l.level_id ASC;
        """
        rows = await conn.fetch(query)
        await conn.close() # 記得關閉連線

        # 4. 將資料庫結果，整理成前端需要的格式
        levels_data = []
        for row in rows:
            db_status = row["db_status"]
            
            # 狀態轉換邏輯
            if db_status == 'Completed':
                frontend_status = 'completed'
            elif db_status in ['Not started', 'in progress']:
                frontend_status = 'unlocked'
            else:
                # 如果這關連紀錄都沒有 (代表還沒解鎖)
                # 預設：第 1 關強迫解鎖，其他關卡鎖定
                frontend_status = 'unlocked' if row["level_id"] == 1 else 'locked'

            # 時間格式化處理
            time_str = None
            if row["completed_at"]:
                time_str = row["completed_at"].strftime("%M:%S")

            levels_data.append({
                "id": row["level_id"],
                "title": row["title"],
                "petals": row["petals"],
                "time": time_str,
                "status": frontend_status
            })

        return {"levels": levels_data}

    except Exception as e:
        print(f"資料庫查詢發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))
        # 印出真正的報錯原因到 Docker 日誌裡
        print(f"AI Error Trace: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# 網址中的 {level_id} 會自動變成函數裡的參數
@app.get("/api/levels/{level_id}")
async def get_level_detail(level_id: int):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 根據傳入的 level_id 去資料庫抓題目
        cur.execute("SELECT * FROM level WHERE level_id = %s", (level_id,))
        level = cur.fetchone()
        
        if not level:
            raise HTTPException(status_code=404, detail="找不到該關卡資料")
            
        # 取得該關卡的公開測資作為範例
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s AND is_hidden = FALSE", (level_id,))
        examples = cur.fetchall()
        
        return {
            "level": level,
            "examples": examples
        }
    finally:
        cur.close()
        conn.close()

# --- 取得所有關卡列表 (供關卡選擇頁面使用) ---
@app.get("/api/levels")
async def get_all_levels():
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 從資料庫抓取所有啟用的關卡，並把 level_id 重新命名為 id 讓前端好讀取
        cur.execute("SELECT level_id AS id, title, petals FROM level WHERE active = TRUE ORDER BY level_id ASC")
        levels = cur.fetchall()
        
        # ⚠️ 因為目前我們還沒做「使用者登入與通關紀錄 (user_level表)」
        # 為了讓您可以測試每一關，我們先強制把所有關卡的狀態都設定為 'unlocked' (已解鎖)
        for level in levels:
            level['status'] = 'unlocked'
            
        return {"levels": levels}
    finally:
        cur.close()
        conn.close()

# --- 修改判題路由，根據指定關卡抓取對應測資 ---
@app.post("/api/judge/{level_id}")
async def judge_specific_level(level_id: int, req: JudgeRequest):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 根據 level_id 抓取該關卡的所有測資 (包含隱藏)
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s", (level_id,))
        testcases = cur.fetchall()
        
        # 呼叫判題邏輯
        from judge import run_c_code_with_testcases
        results = run_c_code_with_testcases(req.code, testcases)
        return results
    finally:
        cur.close()
        conn.close()

@app.post("/api/judge/current")
async def judge_current_level(req: JudgeRequest):
    """進階版：抓取第一題測資，並呼叫多重測資比對引擎"""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 抓取第一題的所有測資 (包含隱藏)
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = 1")
        testcases = cur.fetchall()
        
        # 呼叫判題邏輯
        results = run_c_code_with_testcases(req.code, testcases)
        return results
    finally:
        cur.close()
        conn.close()

# ==========================================
# --- 新增：取得商店商品列表 ---
# ==========================================
@app.get("/api/shop")
async def get_shop_items():
    # 讀取 Docker 環境中的資料庫連線字串
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        # 建立非同步資料庫連線
        conn = await asyncpg.connect(db_url)
        
        # 從資料庫的 shop 表撈取所有商品
        query = "SELECT goods_id, good_name, goods_price, goods_info FROM shop ORDER BY goods_id ASC;"
        rows = await conn.fetch(query)
        await conn.close()

        # 將資料庫欄位轉換成前端 shop.js 預期的 JSON 格式
        items_data = []
        for row in rows:
            items_data.append({
                "id": row["goods_id"],
                "name": row["good_name"],
                "price": row["goods_price"],
                "desc": row["goods_info"]
                # 註：前端 JS 已有 icon: '🍃' 等預設值，這裡只需回傳核心資料即可
            })

        return {"items": items_data}

    except Exception as e:
        print(f"Shop API 查詢發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# --- 新增：取得使用者目前持有的花瓣數 ---
# ==========================================
@app.get("/api/user/petals")
async def get_user_petals():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        conn = await asyncpg.connect(db_url)
        # 暫時寫死 user_id = 1 來測試，之後有做登入功能再換成動態變數
        query = "SELECT own_petals FROM users WHERE user_id = 1;"
        row = await conn.fetchrow(query)
        await conn.close()

        # 如果有找到資料且 own_petals 不為空，則回傳真實數字，否則預設為 0
        if row and row["own_petals"] is not None:
            return {"own_petals": row["own_petals"]}
        else:
            return {"own_petals": 0}

    except Exception as e:
        print(f"取得使用者花瓣數發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ==========================================
# --- 新增：取得排行榜資料 ---
# ==========================================
@app.get("/api/leaderboard")
async def get_leaderboard(limit: int = 50):
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        conn = await asyncpg.connect(db_url)
        
        # 從資料庫的 users 表撈取玩家，依照總累積花瓣數 (total_petals) 由高到低排序
        query = """
            SELECT username, total_petals 
            FROM users 
            WHERE total_petals IS NOT NULL
            ORDER BY total_petals DESC 
            LIMIT $1;
        """
        rows = await conn.fetch(query, limit)
        await conn.close()

        # 將資料庫欄位轉換成前端 leaderboard.js 預期的 JSON 格式
        rankings_data = []
        for index, row in enumerate(rows):
            rankings_data.append({
                "rank": index + 1, # 名次根據排序結果自動產生 (1, 2, 3...)
                "username": row["username"] or "無名英雄", # 如果沒名字就給預設值
                "score": row["total_petals"]
            })

        return {"rankings": rankings_data}

    except Exception as e:
        print(f"Leaderboard API 查詢發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))