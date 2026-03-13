# backend/main.py
import os
import psycopg2
import json
import glob
import asyncpg  # 🌟 新增：用於非同步連線 PostgreSQL
from psycopg2.extras import RealDictCursor
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from judge import run_c_code_with_testcases
from typing import List, Optional, Dict
import re
from openai import AsyncOpenAI  # 🌟 改用非同步客戶端
from judge import run_c_code
from judge import run_c_code, run_c_code_with_testcases  # 統一把判題引擎在這裡匯入
#合併login
from fastapi import FastAPI, BackgroundTasks, HTTPException, Depends
from pydantic import BaseModel, EmailStr
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
import random
import string
from datetime import datetime, timedelta
import asyncio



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
    # 🌟 1. 啟動 RAG 檢索：利用報錯訊息去翻找本地知識庫 (.md 教材)
    # 如果沒有報錯訊息，就預設搜尋 C 語言基礎
    search_query = req.error_message if req.error_message else "C語言 基礎 語法"
    retrieved_docs = retrieve_knowledge(search_query)

    # 🌟 2. 結合 RAG 與蘇格拉底教學法的強大 Prompt
    prompt = f"""你是一個專業且充滿耐心的 C 語言程式教學助教（一隻名叫快樂小狗的吉祥物）。
學生在第 {req.level_id} 關遇到了困難。
請根據學生的程式碼與報錯，產生一道「單選題（包含兩個選項）」，透過「給予提示」來引導他們思考，而不是直接給出正確答案。

【教材知識庫參考】
請參考以下從知識庫中檢索出的官方教材，確保你的講解與教材觀念一致：
{retrieved_docs}

【教學方針（最高指導原則）】
1. 採用「蘇格拉底教學法」：用提問或觀念提示來引導，絕對不要直接寫出完整的正確程式碼給學生抄。
2. 說明要極度白話，適合零基礎初學者。
3. 如果是邏輯錯誤（如 && 與 || 用錯），請舉生活中的簡單例子說明兩者的差異。
4. 兩個選項的差異要明確：一個是「常見的錯誤思考方向」，一個是「正確的思考方向」。

【學生程式碼】
```c
{req.code}
【報錯訊息】
{req.error_message}

【嚴格輸出限制】
請「必須」且「只能」以純 JSON 格式回傳，不要有任何 Markdown 標記。格式必須如下：
{{
"question": "（結合教材觀念，點出程式碼哪裡怪怪的，並給予思考方向的提示，語氣活潑加個汪🐶）",
"choices": [
{{
"text": "A. （初學者常見的錯誤想法或迷思）",
"is_correct": false,
"feedback": "（點出這個想法的盲點，引導他重新思考為什麼不對）"
}},
{{
"text": "B. （正確的邏輯方向，例如：應該要同時排除兩個條件才對）",
"is_correct": true,
"feedback": "（稱讚他觀念正確！並鼓勵他依照這個『方向』去修改程式碼試試看，不要直接給 code）"
}}
]
}}
"""

    try:
        # 3. 呼叫 LLM 
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo", 
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3 
        )
    
        ai_response_text = response.choices[0].message.content

        # 4. 清洗與解析 JSON
        import re
        match = re.search(r'\{.*\}', ai_response_text, re.DOTALL)
        if match:
            clean_json_str = match.group(0)
            parsed_data = json.loads(clean_json_str)
            if "question" in parsed_data and "choices" in parsed_data:
                return parsed_data
            
        return json.loads(ai_response_text)
    
    except Exception as e:
        print(f"Scaffold Error: {e}")
        # 防呆機制
        return {
            "question": "哎呀，我的大腦剛才稍微當機了一下 😵‍💫<br>不過看這個紅字，通常是語法漏了什麼，你要不要檢查一下每一行的結尾？汪！🐶",
            "choices": [
                {
                    "text": "A. 我去檢查看看有沒有漏掉分號 (;)",
                    "is_correct": True,
                    "feedback": "沒錯！C語言最容易忘記分號了，依照這個方向去檢查看看吧！"
                },
                {
                    "text": "B. 我覺得程式碼很完美",
                    "is_correct": False,
                    "feedback": "再仔細看一下嘛汪！編譯器是不會騙人的喔🐶"
                }
            ]
        }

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


# login merge
# 正式環境換 Redis + TTL
verification_codes: Dict[str, dict] = {}


# 寄信設定 (改用 os.getenv 讀取環境變數)
conf = ConnectionConfig(
    MAIL_USERNAME=os.getenv("SMTP_USER", "default_user"),
    MAIL_PASSWORD=os.getenv("SMTP_PASSWORD", "default_password"),
    MAIL_FROM=os.getenv("SMTP_FROM", "default@example.com"),
    MAIL_PORT=int(os.getenv("SMTP_PORT", 587)),  # 確保 Port 是整數
    MAIL_SERVER=os.getenv("SMTP_HOST", "smtp.example.com"),
    MAIL_STARTTLS=True,
    MAIL_SSL_TLS=False,
    TEMPLATE_FOLDER=None,  # 不用 html 模板
)

class EmailRequest(BaseModel):
    email: EmailStr

class VerifyCodeRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str

def generate_code(length=6) -> str:
    return ''.join(random.choices(string.digits, k=length))

async def send_verification_email(email: str, code: str):
    message = MessageSchema(
        subject="穿山甲學程式 - 密碼重設驗證碼",
        recipients=[email],
        body=f"你的驗證碼是：{code}\n有效期限 {VERIFICATION_CODE_EXPIRE_MINUTES} 分鐘。\n請勿將此碼給任何人。", # 👈 修改這行
        subtype="plain"
    )
    fm = FastMail(conf)
    try:
        await fm.send_message(message)
    except Exception as e:
        print(f"寄信失敗: {e}")
        raise HTTPException(status_code=500, detail="寄信失敗，請稍後再試")

@app.post("/api/forgot-password/request")
async def request_verification_code(
    request: EmailRequest,
    background_tasks: BackgroundTasks
):
    email = request.email.lower()

    # 產生碼 & 過期時間
    code = generate_code()
    expire = datetime.utcnow() + timedelta(minutes=VERIFICATION_CODE_EXPIRE_MINUTES) # 👈 修改這行

    # 存起來（覆蓋舊的）
    verification_codes[email] = {"code": code, "expire": expire}

    # 背景寄信（不擋回應）
    background_tasks.add_task(send_verification_email, email, code)

    return {"message": "驗證碼已寄出，請檢查信箱", "email": email}

@app.post("/api/forgot-password/reset")
async def reset_password_with_code(request: VerifyCodeRequest):
    email = request.email.lower()
    now = datetime.utcnow()

    if email not in verification_codes:
        raise HTTPException(status_code=400, detail="無效的請求或驗證碼已過期")

    data = verification_codes[email]
    if now > data["expire"]:
        del verification_codes[email]
        raise HTTPException(status_code=400, detail="驗證碼已過期")

    if data["code"] != request.code:
        raise HTTPException(status_code=400, detail="驗證碼錯誤")

    # 這裡更新資料庫密碼
    # 有 users 資料表，之後再接
    print(f"密碼重設成功！email: {email}, 新密碼: {request.new_password}")

    # 清除已用過的碼
    del verification_codes[email]

    return {"message": "密碼已成功重設，請重新登入"}

# ==========================================
# --- 新增：取得個人資訊 (Profile) ---
# ==========================================
@app.get("/api/user/profile")
async def get_user_profile():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        conn = await asyncpg.connect(db_url)
        # 暫時寫死 user_id = 1 來測試，之後有做登入功能再換成動態抓取
        query = "SELECT username, created, total_petals, fertilizer FROM users WHERE user_id = 1;"
        row = await conn.fetchrow(query)
        await conn.close()

        if row:
            # 將 TIMESTAMPTZ 格式化為 YYYY-MM-DD
            created_time = row["created"].strftime("%Y-%m-%d") if row["created"] else "未知"
            return {
                "username": row["username"],
                "created": created_time,
                "total_petals": row["total_petals"],
                "fertilizer": row["fertilizer"]
            }
        else:
            raise HTTPException(status_code=404, detail="找不到使用者資料")

    except Exception as e:
        print(f"取得個人資訊發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    

# --- 新增：使用肥料 (更新樹的進度與肥料庫存) ---
# ==========================================
@app.post("/api/user/fertilize")
async def use_fertilizer():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        conn = await asyncpg.connect(db_url)
        # 暫時寫死 user_id = 1 來測試
        row = await conn.fetchrow("SELECT fertilizer, tree_growing FROM users WHERE user_id = 1;")
        
        if not row:
            await conn.close()
            raise HTTPException(status_code=404, detail="找不到使用者資料")
            
        if row["fertilizer"] <= 0:
            await conn.close()
            raise HTTPException(status_code=400, detail="肥料不足")

        if row["tree_growing"] >= 60:
            await conn.close()
            raise HTTPException(status_code=400, detail="櫻花樹已經達到最大階段")

        # 計算新的值：肥料-1，經驗值+1
        new_fertilizer = row["fertilizer"] - 1
        new_tree_growing = row["tree_growing"] + 1

        # 更新進資料庫
        await conn.execute(
            "UPDATE users SET fertilizer = $1, tree_growing = $2 WHERE user_id = 1;",
            new_fertilizer, new_tree_growing
        )
        await conn.close()
        
        return {"success": True, "fertilizer": new_fertilizer, "tree_growing": new_tree_growing}

    except Exception as e:
        print(f"施肥發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))