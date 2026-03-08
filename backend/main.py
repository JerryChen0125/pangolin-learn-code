# backend/main.py
import os
import psycopg2
from psycopg2.extras import RealDictCursor
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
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
        # 印出真正的報錯原因到 Docker 日誌裡
        print(f"AI Error Trace: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# --- 取得關卡與測資資訊 ---
@app.get("/api/current-level")
async def get_first_level():
    """取得「第一題」的資訊 (暫時替代方案，供單一頁面測試使用)"""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 固定抓 level_id = 1
        cur.execute("SELECT * FROM level WHERE level_id = 1")
        level = cur.fetchone()
        
        if not level:
            raise HTTPException(status_code=404, detail="找不到第一題資料")
            
        # 取得該關卡的公開測資作為範例
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = 1 AND is_hidden = FALSE")
        examples = cur.fetchall()
        
        return {
            "level": level,
            "examples": examples
        }
    finally:
        cur.close()
        conn.close()


# --- 程式碼判題引擎 ---
@app.post("/api/judge")
async def judge_code_basic(req: JudgeRequest):
    """基本版：只負責把程式碼拿去跑，不比對答案"""
    result = run_c_code(req.code)
    return result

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