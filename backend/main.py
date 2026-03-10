# backend/main.py
import os
import psycopg2
import json
import glob
from psycopg2.extras import RealDictCursor
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import AsyncOpenAI
from judge import run_c_code_with_testcases
from typing import List, Optional

# ==========================================
# 1. 系統與環境設定
# ==========================================
load_dotenv()

app = FastAPI(title="Pangolin Learn Code API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# ==========================================
# 2. 資料庫連線與資料模型
# ==========================================
def get_db_connection():
    conn = psycopg2.connect(
        os.getenv("DATABASE_URL"),
        cursor_factory=RealDictCursor 
    )
    return conn

class JudgeRequest(BaseModel):
    code: str

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    level_id: int              # 現在在哪一關
    message: str               # 學生這次問了什麼
    code: str                  # 學生目前的程式碼
    error_message: str         # 終端機目前的錯誤訊息 (如果有的話)
    history: List[ChatMessage] # 過去的對話紀錄

class RunRequest(BaseModel):
    code: str
    custom_input: str

# ==========================================
# 3. RAG 知識庫檢索函數
# ==========================================
def retrieve_knowledge(user_message: str, top_k: int = 3) -> str:
    """
    微型 RAG 檢索器：讀取 /app/knowledge 底下所有的 .md 檔案，
    根據學生的問題，找出最相關的段落。
    """
    knowledge_dir = "/app/knowledge"
    all_chunks = []

    # 1. 走訪 llvm 和 mslearn 目錄下的所有 .md 檔案
    if os.path.exists(knowledge_dir):
        for root, dirs, files in os.walk(knowledge_dir):
            for file in files:
                if file.endswith(".md"):
                    file_path = os.path.join(root, file)
                    with open(file_path, 'r', encoding='utf-8') as f:
                        content = f.read()
                        # 用兩個換行符號將文章切分成「段落」
                        paragraphs = content.split('\n\n')
                        for p in paragraphs:
                            if len(p.strip()) > 20: # 過濾掉太短的標題
                                all_chunks.append(p.strip())

    if not all_chunks:
        return "目前沒有找到相關的本地知識庫。"

    # 2. 簡單關鍵字比對 (簡易版向量搜尋)
    query_words = user_message.replace("?", "").replace("！", "").replace("請問", "").split()
    if not query_words:
        query_words = [user_message]

    scored_chunks = []
    for chunk in all_chunks:
        # 計算這個段落命中幾個學生的關鍵字
        score = sum(1 for word in query_words if word.lower() in chunk.lower())
        if score > 0:
            scored_chunks.append((score, chunk))

    # 3. 排序並取出最高分段落
    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    best_chunks = [chunk for score, chunk in scored_chunks[:top_k]]

    if best_chunks:
        return "\n\n---\n\n".join(best_chunks)
    else:
        return "知識庫中沒有找到與此問題直接相關的段落。"

# ==========================================
# 4. API 路由 (Routes)
# ==========================================

# --- AI 小狗助教聊天室 (整合 RAG 與狀態感知) ---
@app.post("/api/chat")
async def chat_with_ai(req: ChatRequest):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # 【RAG 檢索 1】：去資料庫抓這關的題目和測資
        cur.execute("SELECT title, description, input_description, output_description FROM level WHERE level_id = %s", (req.level_id,))
        level_info = cur.fetchone()
        
        # 【RAG 檢索 2】：呼叫知識檢索器，去 .md 檔找教材答案
        retrieved_docs = retrieve_knowledge(req.message)
        
        # 組裝強大的 System Prompt
        system_prompt = f"""
        你是一位名叫「小狗助教」的 C 語言程式導師。個性溫和、會用可愛語氣說話（句尾可以加個「汪！」）。
        你的目標是「引導」學生思考，絕對不要直接給出完整正確程式碼。

        【官方教材與知識庫參考 (來自 LLVM / MSLearn)】
        請優先參考以下教材內容來回答學生的問題。如果教材中有提到相關觀念，請引用教材的說法。
        {retrieved_docs}

        【當前關卡資訊】
        標題：{level_info['title'] if level_info else '未知'}
        描述：{level_info['description'] if level_info else '未知'}
        輸入說明：{level_info['input_description'] if level_info else '未知'}
        輸出說明：{level_info['output_description'] if level_info else '未知'}

        【學生當前的程式碼】
        ```c
        {req.code}
        ```

        【學生終端機目前的狀態/報錯】
        {req.error_message if req.error_message else "目前沒有明顯報錯，或學生尚未執行。"}

        請根據上述資訊，精準回答學生的問題。如果學生問「我哪裡錯了」，請先看他的程式碼與報錯訊息，給予方向提示。
        """

        # 組裝對話歷史
        messages = [{"role": "system", "content": system_prompt}]
        
        for msg in req.history[-6:]:
            messages.append({"role": msg.role, "content": msg.content})
            
        messages.append({"role": "user", "content": req.message})

        # 【生成階段】：呼叫 OpenAI
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=messages,
            temperature=0.7
        )
        return {"reply": response.choices[0].message.content}
    except Exception as e:
        print(f"AI Error Trace: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        conn.close()

# --- 取得所有關卡與解鎖狀態 (供地圖頁面使用) ---
@app.get("/api/levels")
async def get_all_levels():
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        # [防呆] 自動建立 1號測試玩家
        cur.execute("SELECT user_id FROM users WHERE user_id = 1")
        if not cur.fetchone():
            cur.execute("INSERT INTO users (user_id, username, usertype) VALUES (1, '測試玩家', 'user')")
            conn.commit()

        # 抓取所有關卡
        cur.execute("SELECT level_id AS id, title, petals FROM level WHERE active = TRUE ORDER BY level_id ASC")
        levels = cur.fetchall()

        # 抓取 1號玩家 的最高通關進度
        cur.execute("SELECT MAX(level_id) as max_level FROM user_level WHERE user_id = 1 AND status = 'Completed'")
        result = cur.fetchone()
        max_completed = result['max_level'] if result['max_level'] else 0

        # 動態判定解鎖狀態
        for level in levels:
            if level['id'] <= max_completed:
                level['status'] = 'completed' # 已經打贏的
            elif level['id'] == max_completed + 1:
                level['status'] = 'unlocked'  # 最新解鎖可挑戰的！
            else:
                level['status'] = 'locked'    # 還沒解鎖的石頭

        return {"levels": levels}
    finally:
        cur.close()
        conn.close()

# --- 取得指定關卡細節與測資 (供遊戲編輯器使用) ---
@app.get("/api/levels/{level_id}")
async def get_level_detail(level_id: int):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        cur.execute("SELECT * FROM level WHERE level_id = %s", (level_id,))
        level = cur.fetchone()
        
        if not level:
            raise HTTPException(status_code=404, detail="找不到該關卡資料")
            
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s AND is_hidden = FALSE", (level_id,))
        examples = cur.fetchall()
        
        return {"level": level, "examples": examples}
    finally:
        cur.close()
        conn.close()

# --- 判題引擎：過關後寫入資料庫解鎖下一關 ---
@app.post("/api/judge/{level_id}")
async def judge_specific_level(level_id: int, req: JudgeRequest):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s", (level_id,))
        testcases = cur.fetchall()
        
        results = run_c_code_with_testcases(req.code, testcases)

        # 🌟 如果答案全對 (AC)，寫入通關紀錄！
        if results["status"] == "success":
            cur.execute("SELECT * FROM user_level WHERE user_id = 1 AND level_id = %s", (level_id,))
            record = cur.fetchone()

            if not record:
                cur.execute("INSERT INTO user_level (user_id, level_id, status) VALUES (1, %s, 'Completed')", (level_id,))
            else:
                cur.execute("UPDATE user_level SET status = 'Completed' WHERE user_id = 1 AND level_id = %s", (level_id,))
            
            conn.commit()

        return results
    finally:
        cur.close()
        conn.close()

# 新增單純執行的 API
@app.post("/api/run")
async def run_code_endpoint(req: RunRequest):
    from judge import run_custom_code
    return run_custom_code(req.code, req.custom_input)