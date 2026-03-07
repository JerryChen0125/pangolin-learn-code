import os
import asyncpg  # 🌟 新增：用於非同步連線 PostgreSQL
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import AsyncOpenAI  # 🌟 改用非同步客戶端
from judge import run_c_code

load_dotenv()

app = FastAPI()

# CORS 設定
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 🌟 初始化非同步大腦
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

class JudgeRequest(BaseModel):
    code: str

class ChatRequest(BaseModel):
    message: str

@app.post("/api/judge")
async def judge_code(req: JudgeRequest):
    # 判題引擎通常是 CPU 密集，我們直接呼叫即可
    result = run_c_code(req.code)
    return result

@app.post("/api/chat")
async def chat_with_ai(req: ChatRequest):
    try:
        # 🌟 使用 await 調用，這樣才不會卡住 FastAPI 的 Event Loop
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