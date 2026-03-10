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
import re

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

class ScaffoldRequest(BaseModel):
    level_id: int
    code: str
    error_message: str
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

# ==========================================
# 🌟 AI 動態出題引擎 (Scaffolding) 模型與路由
# ==========================================

class ScaffoldRequest(BaseModel):
    level_id: int
    code: str
    error_message: str

@app.post("/api/scaffold")
async def generate_scaffold(req: ScaffoldRequest):
# 1. 精心設計的 Prompt，嚴格限制輸出格式與教學難度
    prompt = f"""你是一個親切的 C 語言程式教學助教（一隻名叫快樂小狗的吉祥物）。
學生在第 {req.level_id} 關遇到了編譯錯誤或執行錯誤。
請根據學生的程式碼與報錯訊息，產生一道「單選題（包含兩個選項）」，一步步引導學生找出錯誤。

【教學方針與程度限制（非常重要）】
1. 目標對象是「完全零基礎」的程式初學者。
2. 解釋必須「極度白話、簡單、具體」。
3. 絕對「禁止」提及指標 (pointers)、記憶體配置 (malloc/free)、記憶體位址等進階術語。
4. 如果是變數沒宣告，請說「忘記準備一個箱子(變數)來裝東西了」，不要講「未配置記憶體」。
5. 如果是少分號，請直接提醒分號。

【學生程式碼】
```c
{req.code}
【報錯訊息】
{req.error_message}

【嚴格輸出限制】
請「必須」且「只能」以純 JSON 格式回傳，不要包含任何開場白、結語或 Markdown 標記。
你的 JSON 必須完全符合以下結構：
{{
"question": "這裡放你引導學生的問題描述，語氣要活潑鼓勵（句尾可加個汪🐶）。可以使用


來換行，或 <code>標籤</code> 來標示程式碼。",
"choices": [
{{
"text": "A. 這裡放一個錯誤的常見迷思或選項",
"is_correct": false,
"feedback": "這裡放學生選錯時的提示，引導他再想想"
}},
{{
"text": "B. 這裡放正確的解決方案",
"is_correct": true,
"feedback": "這裡放學生選對時的稱讚，並具體告訴他去修改程式碼的哪裡"
}}
]
}}
"""

    try:
        # 2. 呼叫 LLM (使用 AsyncOpenAI)
        # 將 temperature 設低一點 (0.3)，讓模型產生的 JSON 格式更穩定
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo", 
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3 
        )
        
        ai_response_text = response.choices[0].message.content

        # 3. 清洗與解析 JSON (防禦機制：對付本地 LLM 多嘴加上的 markdown)
        import re
        match = re.search(r'\{.*\}', ai_response_text, re.DOTALL)
        if match:
            clean_json_str = match.group(0)
            parsed_data = json.loads(clean_json_str)
            
            # 確保 AI 有乖乖產生正確的格式
            if "question" in parsed_data and "choices" in parsed_data:
                return parsed_data
                
        # 如果正則表達式沒抓到，嘗試直接解析
        return json.loads(ai_response_text)

    except Exception as e:
        print(f"Scaffold Error: {e}")
        try:
            print(f"AI Raw Response: {ai_response_text}")
        except:
            pass
            
        # 【防呆機制】如果 AI 罷工、產生非 JSON，回傳一個備用的基礎題目
        return {
            "question": "哎呀，我的大腦剛才稍微當機了一下 😵‍💫<br>不過看這個紅字，通常是語法漏了什麼，你要不要檢查一下每一行的結尾？汪！🐶",
            "choices": [
                {
                    "text": "A. 我去檢查看看有沒有漏掉分號 (;)",
                    "is_correct": True,
                    "feedback": "沒錯！C語言最容易忘記分號了，快去加上吧！"
                },
                {
                    "text": "B. 我覺得程式碼很完美",
                    "is_correct": False,
                    "feedback": "再仔細看一下嘛汪！編譯器是不會騙人的喔🐶"
                }
            ]
        }