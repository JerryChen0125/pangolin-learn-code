# backend/main.py
import os
import psycopg2
import json
import glob
import asyncpg
from psycopg2.extras import RealDictCursor
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from typing import List, Optional, Dict
import re
from openai import AsyncOpenAI
from fastapi import FastAPI, BackgroundTasks, HTTPException, Depends, Request, Cookie
from fastapi.responses import JSONResponse
from pydantic import BaseModel, EmailStr
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
import random
import string
from datetime import datetime, timedelta
import asyncio

# 引入自訂模組
from judge import run_custom_code, run_c_code_with_testcases, lint_c_code
from rag import init_knowledge_base, retrieve_knowledge_vector

# 🌟 新增：全域變數紀錄當前登入者 (解決前端跨域無法傳遞 Cookie 且不能改寫其他 JS 的限制)
CURRENT_LOGGED_IN_USER = 1

# 🌟 新增：專門用來脫掉 AI 外套 (Markdown) 的清洗機
def clean_json_string(raw_str: str) -> str:
    cleaned = raw_str.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\n", "", cleaned)
        cleaned = re.sub(r"\n```$", "", cleaned)
    return cleaned.strip()

# ==========================================
# 1. 系統與環境設定
# ==========================================
load_dotenv()

app = FastAPI(title="Pangolin Learn Code API")

# 伺服器啟動時，自動初始化向量知識庫
@app.on_event("startup")
async def startup_event():
    await init_knowledge_base()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

VERIFICATION_CODE_EXPIRE_MINUTES = 10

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
    time_spent: int = 0

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    level_id: int              
    message: str               
    code: str                  
    error_message: str         
    history: List[ChatMessage] 

class RunRequest(BaseModel):
    code: str
    custom_input: str

class ScaffoldRequest(BaseModel):
    level_id: int
    code: str
    error_message: str

class LintRequest(BaseModel):
    code: str

class AIDetectRequest(BaseModel):
    code: str
    lang: str = "c"

# ==========================================
# 3. 獨立工具 API 路由
# ==========================================
@app.post("/api/lint")
async def lint_code_endpoint(req: LintRequest):
    return lint_c_code(req.code)

@app.post("/api/run")
async def run_code_endpoint(req: RunRequest):
    return run_custom_code(req.code, req.custom_input)

@app.post("/api/ai-detect")
async def ai_detect_endpoint(req: AIDetectRequest):
    code = req.code[:8000]
    
    if not code.strip():
        return {"ok": False, "error": "沒有提供程式碼"}

    prompt = (
        "你是極度精簡且專業的 C 語言程式審核助手。\n"
        "會給你一串 C 語言程式碼，幫我分析此程式碼是否有問題。\n"
        "用繁體中文回答。\n"
        "格式請嚴格遵守以下排列：\n"
        "1.問題種類：[種類]\n"
        "2.問題行數範圍：[第?行到第?行]\n"
        "3.問題原因：[原因]\n"
        "4.建議修改方式：[用引導的，不要直接給要改什麼]\n"
    )

    try:
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": code}
            ],
            max_tokens=300,
            temperature=0
        )
        ai_text = response.choices[0].message.content
        return {"ok": True, "ai": ai_text}
    except Exception as e:
        print("❌ ai-detect 錯誤：", str(e))
        return {"ok": False, "error": "伺服器內部錯誤，請稍後重試"}

# ==========================================
# 4. 核心教學與 AI 路由 (整合 RAG 向量檢索)
# ==========================================
@app.post("/api/chat")
async def chat_with_ai(req: ChatRequest):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        safe_code = req.code[:1500] + "\n...(程式碼過長已截斷)" if len(req.code) > 1500 else req.code
        safe_error = req.error_message[:1000] + "\n...(報錯過長已截斷)" if len(req.error_message) > 1000 else req.error_message
        safe_message = req.message[:500] + "..." if len(req.message) > 500 else req.message

        cur.execute("SELECT title, description, input_description, output_description FROM level WHERE level_id = %s", (req.level_id,))
        level_info = cur.fetchone()
        
        # 🌟 呼叫全新的向量檢索模組
        retrieved_docs = await retrieve_knowledge_vector(safe_message)
        safe_docs = retrieved_docs[:2000] + "\n...(知識庫過長已截斷)" if len(retrieved_docs) > 2000 else retrieved_docs
        
        system_prompt = f"""
        你是一位名叫「穿山甲助教」的 C 語言程式導師。個性溫和、會用可愛語氣說話）。
        你的目標是「引導」學生思考，絕對不要直接給出完整正確程式碼。

        【官方教材與知識庫參考】
        {safe_docs}

        【當前關卡資訊】
        標題：{level_info['title'] if level_info else '未知'}
        描述：{level_info['description'] if level_info else '未知'}

        【學生當前的程式碼】
        {safe_code}

        【學生終端機目前的狀態/報錯】
        {safe_error if safe_error else "無明顯報錯"}

        【嚴格輸出格式限制】
        你必須且「只能」以純 JSON 格式回傳，格式如下：
        {{
            "reply": "你的回覆內容（字串，可使用 <br> 換行，請用可愛的語氣解答）",
            "js_simulator_code": "",
            "loop_info": {{}}
        }}

        ⚠️ 極度重要警告：
        除非學生明確在問「迴圈的運作步驟」，否則 `js_simulator_code` 必須保持為空字串 `""`！絕對不可以自動填寫任何範例程式碼，不然網頁會一直跳出動畫干擾學生！
        """

        messages = [{"role": "system", "content": system_prompt}]
        
        for msg in req.history[-4:]:
            messages.append({"role": msg.role, "content": msg.content[:500]})
            
        messages.append({"role": "user", "content": safe_message})

        response = await client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=messages,
            temperature=0.7,
            response_format={ "type": "json_object" }
        )
        
        # 🌟 修改：先讓字串經過清洗機，再進行解析
        raw_content = response.choices[0].message.content
        cleaned_content = clean_json_string(raw_content)
        return json.loads(cleaned_content)
        
    except Exception as e:
        print(f"AI Error Trace: {e}")
        return {"reply": "連線大腦時發生了一點小錯誤", "js_simulator_code": ""}
    finally:
        cur.close()
        conn.close()

@app.post("/api/scaffold")
async def generate_scaffold(req: ScaffoldRequest):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        cur.execute("SELECT title, description FROM level WHERE level_id = %s", (req.level_id,))
        level_info = cur.fetchone()
    except Exception as e:
        print(f"DB Error in scaffold: {e}")
        level_info = None
    finally:
        cur.close()
        conn.close()

    level_title = level_info['title'] if level_info else '未知題目'
    level_desc = level_info['description'] if level_info else '未知題目描述'

    safe_code = req.code[:1500] + "\n...(程式碼過長已截斷)" if len(req.code) > 1500 else req.code
    safe_error = req.error_message[:1000] + "\n...(報錯過長已截斷)" if len(req.error_message) > 1000 else req.error_message

    search_query = safe_error if safe_error else "C語言 基礎 語法 迴圈"
    
    # 🌟 呼叫全新的向量檢索模組
    retrieved_docs = await retrieve_knowledge_vector(search_query)
    safe_docs = retrieved_docs[:2000] + "\n...(知識庫過長已截斷)" if len(retrieved_docs) > 2000 else retrieved_docs

    prompt = f"""你是一個專業且充滿耐心的 C 語言程式教學助教（一隻名叫快樂專山甲的吉祥物）。
學生正在挑戰關卡：【{level_title}】
本關題目要求：{level_desc}

請根據「題目要求」、「學生的程式碼」與「報錯」，產生一道「單選題（包含兩個選項）」，透過「給予提示」來引導他們思考。

【教材知識庫參考】
{safe_docs}

【教學方針與超級重點】
1. 🚨偏題檢查 (非常重要)：請務必先比對「學生程式碼」與「題目要求」。如果學生的邏輯跟題目目標不符，請優先在 question 中提醒他題目的真正目標！
2. 採用「蘇格拉底教學法」，絕對不要直接寫出完整的正確程式碼。
3. 說明要極度白話，適合零基礎初學者。

【全新任務：動態迴圈追蹤】
如果你發現學生的程式碼中有「迴圈」或是「變數邏輯計算錯誤」，請將學生的 C 語言迴圈翻譯成一段 JavaScript 程式碼字串，讓前端畫出變數變化給學生看！

【學生程式碼】
{safe_code}

【報錯訊息】
{safe_error}

【嚴格輸出限制】
請「必須」且「只能」以純 JSON 格式回傳，絕對不要加上任何 Markdown 的 ```json 標記。格式必須如下：
{{
    "question": "（結合教材觀念，點出程式碼哪裡怪怪的，若偏題請溫柔提醒，語氣活潑加個汪🐶）",
    "js_simulator_code": "",
    "loop_info": {{ "condition": "i < 3", "body": "sum = sum + i" }},
    "choices": [
        {{
            "text": "A. （初學者常見的錯誤想法或迷思）",
            "is_correct": false,
            "feedback": "（點出這個想法的盲點）"
        }},
        {{
            "text": "B. （正確的邏輯方向）",
            "is_correct": true,
            "feedback": "（稱讚他觀念正確！鼓勵他去修改試試看）"
        }}
    ]
}}

⚠️ 注意：除非這題真的是迴圈題或是學生需要看動畫，否則 `js_simulator_code` 必須保持空字串 `""`。
"""

    try:
        response = await client.chat.completions.create(
            model="gpt-3.5-turbo", 
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
            response_format={ "type": "json_object" } 
        )
    
        # 🌟 修改：Scaffold 同樣經過清洗機
        raw_content = response.choices[0].message.content
        cleaned_content = clean_json_string(raw_content)
        ai_response_dict = json.loads(cleaned_content)
        
        if "js_simulator_code" not in ai_response_dict:
            ai_response_dict["js_simulator_code"] = ""
            
        return ai_response_dict
    
    except Exception as e:
        print(f"Scaffold Error: {e}")
        return {
            "question": "哎呀，我的大腦剛才稍微當機了一下 😵‍💫<br>不過看這個紅字，通常是語法漏了什麼，你要不要檢查一下每一行的結尾？汪！🐶",
            "js_simulator_code": "",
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
# 5. 遊戲進度與資料庫路由
# ==========================================
@app.get("/api/levels")
async def get_all_levels(user_id: Optional[str] = Cookie(None)):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = int(user_id) if user_id else CURRENT_LOGGED_IN_USER
        cur.execute("""
            INSERT INTO users (user_id, username, password, usertype) 
            VALUES (1, '測試玩家', 'testpass', 'user') 
            ON CONFLICT (user_id) DO NOTHING
        """)
        conn.commit()

        cur.execute("SELECT level_id AS id, title, petals, secondpass_petals, threepass_petals FROM level WHERE active = TRUE ORDER BY level_id ASC")
        levels = cur.fetchall()

        cur.execute("SELECT level_id, time_spent FROM user_level WHERE user_id = %s AND status = 'completed'", (uid,))
        user_records = {row['level_id']: row['time_spent'] for row in cur.fetchall()}

        max_completed = max(user_records.keys()) if user_records else 0

        for level in levels:
            lid = level['id']
            level['time_spent'] = user_records.get(lid) 
            
            if lid <= max_completed:
                level['status'] = 'completed'
            elif lid == max_completed + 1:
                level['status'] = 'unlocked'
            else:
                level['status'] = 'locked'

        return {"levels": levels}
    except Exception as e:
        print(f"取得關卡列表錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        conn.close()

@app.get("/api/levels/{level_id}")
async def get_level(level_id: int):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        cur.execute("SELECT * FROM level WHERE level_id = %s", (level_id,))
        level_data = cur.fetchone()
        
        if not level_data:
            raise HTTPException(status_code=404, detail="找不到此關卡")
            
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s AND is_hidden = FALSE", (level_id,))
        examples = cur.fetchall()
        
        return {"level": level_data, "examples": examples}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        conn.close()

@app.post("/api/judge/{level_id}")
async def judge_specific_level(level_id: int, req: JudgeRequest, user_id: Optional[str] = Cookie(None)):
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = int(user_id) if user_id else CURRENT_LOGGED_IN_USER
        cur.execute("SELECT input_data, output_data FROM testcases WHERE level_id = %s", (level_id,))
        testcases = cur.fetchall()
        
        results = run_c_code_with_testcases(req.code, testcases)

        if results["status"] == "success":
            cur.execute("SELECT * FROM user_level WHERE user_id = %s AND level_id = %s", (uid, level_id))
            record = cur.fetchone()

            if not record:
                cur.execute("INSERT INTO user_level (user_id, level_id, status, time_spent) VALUES (%s, %s, 'completed', %s)", (uid, level_id, req.time_spent))
            else:
                old_time = record.get('time_spent')
                if old_time is None or req.time_spent < old_time:
                    cur.execute("UPDATE user_level SET status = 'completed', time_spent = %s WHERE user_id = %s AND level_id = %s", (req.time_spent, uid, level_id))
                else:
                    cur.execute("UPDATE user_level SET status = 'completed' WHERE user_id = %s AND level_id = %s", (uid, level_id))
            
            conn.commit()

        return results
    finally:
        cur.close()
        conn.close()

# ==========================================
# 6. 商店與社群系統
# ==========================================
@app.get("/api/shop")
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

@app.get("/api/user/petals")
async def get_user_petals(user_id: Optional[str] = Cookie(None)):
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    try:
        uid = int(user_id) if user_id else CURRENT_LOGGED_IN_USER
        conn = await asyncpg.connect(db_url)
        query = "SELECT total_petals, own_petals FROM users WHERE user_id = $1;"
        row = await conn.fetchrow(query, uid)
        await conn.close()

        if row:
            return {
                "total_petals": row["total_petals"] if row["total_petals"] is not None else 0,
                "own_petals": row["own_petals"] if row["own_petals"] is not None else 0
            }
        else:
            return {"total_petals": 0, "own_petals": 0}

    except Exception as e:
        print(f"取得使用者花瓣數發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/leaderboard")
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

# ==========================================
# 7. 驗證碼與密碼系統
# ==========================================
verification_codes: Dict[str, dict] = {}

conf = ConnectionConfig(
    MAIL_USERNAME=os.getenv("SMTP_USER", "default_user"),
    MAIL_PASSWORD=os.getenv("SMTP_PASSWORD", "default_password"),
    MAIL_FROM=os.getenv("SMTP_FROM", "default@example.com"),
    MAIL_PORT=int(os.getenv("SMTP_PORT", 587)),
    MAIL_SERVER=os.getenv("SMTP_HOST", "smtp.example.com"),
    MAIL_STARTTLS=True,
    MAIL_SSL_TLS=False,
    TEMPLATE_FOLDER=None,
)
class RegisterRequest(BaseModel):
    username: Optional[str] = None
    account: Optional[str] = None
    email: Optional[str] = None
    password: str

class LoginRequest(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    account: Optional[str] = None
    password: str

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
        body=f"你的驗證碼是：{code}\n有效期限 {VERIFICATION_CODE_EXPIRE_MINUTES} 分鐘。\n請勿將此碼給任何人。",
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
    code = generate_code()
    expire = datetime.utcnow() + timedelta(minutes=VERIFICATION_CODE_EXPIRE_MINUTES)
    verification_codes[email] = {"code": code, "expire": expire}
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

    print(f"密碼重設成功！email: {email}, 新密碼: {request.new_password}")
    del verification_codes[email]
    return {"message": "密碼已成功重設，請重新登入"}

@app.post("/api/register")
async def register_user(request: Request):
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    # 萬用解析：支援 JSON 與 Form Data，確保無論前端怎麼傳，後端都能成功接住並寫入資料庫
    try:
        data = await request.json()
    except:
        try:
            form_data = await request.form()
            data = dict(form_data)
        except:
            data = {}
            
    print(f"🌟 [後端收到註冊請求] 內容為：{data}")

    actual_username = data.get("username") or data.get("account") or data.get("name")
    actual_password = data.get("password") or data.get("pwd")
    raw_email = data.get("email") or data.get("mail")
    actual_email = raw_email if raw_email and str(raw_email).strip() != "" else None

    if not actual_username or not actual_password:
        print("❌ [註冊失敗] 前端沒有提供帳號或密碼")
        raise HTTPException(status_code=400, detail="請提供帳號名稱與密碼")

    try:
        conn = await asyncpg.connect(db_url)

        # 1. 檢查帳號或信箱是否已經存在
        if actual_email:
            query = "SELECT username, email FROM users WHERE username = $1 OR email = $2;"
            existing_user = await conn.fetchrow(query, actual_username, actual_email)
        else:
            query = "SELECT username FROM users WHERE username = $1;"
            existing_user = await conn.fetchrow(query, actual_username)

        if existing_user:
            await conn.close()
            if existing_user["username"] == actual_username:
                raise HTTPException(status_code=400, detail="此帳號已被使用")
            else:
                raise HTTPException(status_code=400, detail="此信箱已註冊過")

        # 2. 將新帳號寫入資料庫
        await conn.execute(
            """
            INSERT INTO users (username, email, password, usertype)
            VALUES ($1, $2, $3, 'user');
            """,
            actual_username, actual_email, actual_password
        )
        
        await conn.close()
        return {"success": True, "message": "註冊成功！", "redirect": "/login.html"}

    except HTTPException:
        raise  # 拋出已自定義的 HTTP 錯誤
    except Exception as e:
        print(f"註冊發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器內部錯誤，請稍後再試")

# ==========================================
# --- 新增：登入功能 ---
# ==========================================
@app.post("/api/login")
async def login_user(request: Request):
    global CURRENT_LOGGED_IN_USER

    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise HTTPException(status_code=500, detail="找不到 DATABASE_URL 環境變數")

    # 萬用解析：支援 JSON 與 Form Data
    try:
        data = await request.json()
    except:
        try:
            form_data = await request.form()
            data = dict(form_data)
        except:
            data = {}
            
    print(f"🌟 [後端收到登入請求] 內容為：{data}")

    identifier = data.get("account") or data.get("email") or data.get("username")
    password = data.get("password") or data.get("pwd")

    if not identifier or not password:
        print("❌ [登入失敗] 前端沒有提供帳號或密碼")
        raise HTTPException(status_code=400, detail="請提供帳號或信箱，以及密碼")

    try:
        conn = await asyncpg.connect(db_url)

        # 根據 username 或 email 到資料庫尋找使用者，並核對密碼
        query = """
            SELECT user_id, username, email, usertype 
            FROM users 
            WHERE (username = $1 OR email = $1) AND password = $2;
        """
        user = await conn.fetchrow(query, identifier, password)
        await conn.close()

        if user:
            # 🌟 將登入成功的帳號 ID 記錄到全域變數中
            CURRENT_LOGGED_IN_USER = user["user_id"]

            response = JSONResponse(content={
                "success": True, 
                "message": "登入成功！",
                "redirect": "/levels.html",
                "user": dict(user)
            })
            # 設定 Cookie 記錄這台電腦登入的是誰 (維持 7 天)
            response.set_cookie(key="user_id", value=str(user["user_id"]), path="/", max_age=7*24*3600)
            return response
        else:
            raise HTTPException(status_code=401, detail="帳號、信箱或密碼錯誤")

    except HTTPException:
        raise
    except Exception as e:
        print(f"登入發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器內部錯誤，請稍後再試")

# ==========================================
# --- 新增：取得個人資訊 (Profile) ---
# ==========================================
@app.get("/api/user/profile")
async def get_user_profile(user_id: Optional[str] = Cookie(None)):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        uid = int(user_id) if user_id else CURRENT_LOGGED_IN_USER
        cur.execute("SELECT username, created_at, total_petals, fertilizer FROM users WHERE user_id = %s;", (uid,))
        row = cur.fetchone()

        if row:
            # 將 TIMESTAMPTZ 格式化為 YYYY-MM-DD
            created_time = row["created_at"].strftime("%Y-%m-%d") if row["created_at"] else "未知"
            return {
                "username": row["username"],
                "created": created_time,
                "total_petals": row["total_petals"],
                "fertilizer": row["fertilizer"]
            }
        else:
            raise HTTPException(status_code=404, detail="找不到使用者資料")

    except HTTPException:
        raise
    except Exception as e:
        print(f"取得個人資訊發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        conn.close()
    

# --- 新增：使用肥料 (更新樹的進度與肥料庫存) ---
# ==========================================
@app.post("/api/user/fertilize")
async def use_fertilizer(user_id: Optional[str] = Cookie(None)):
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        uid = int(user_id) if user_id else CURRENT_LOGGED_IN_USER
        cur.execute("SELECT fertilizer, tree_growing FROM users WHERE user_id = %s;", (uid,))
        row = cur.fetchone()
        
        if not row:
            raise HTTPException(status_code=404, detail="找不到使用者資料")
            
        if row["fertilizer"] <= 0:
            raise HTTPException(status_code=400, detail="肥料不足")

        if row["tree_growing"] >= 60:
            raise HTTPException(status_code=400, detail="櫻花樹已經達到最大階段")

        # 計算新的值：肥料-1，經驗值+1
        new_fertilizer = row["fertilizer"] - 1
        new_tree_growing = row["tree_growing"] + 1

        # 更新進資料庫
        cur.execute(
            "UPDATE users SET fertilizer = %s, tree_growing = %s WHERE user_id = %s;",
            (new_fertilizer, new_tree_growing, uid)
        )
        conn.commit() # 🌟 強制儲存
        
        return {"success": True, "fertilizer": new_fertilizer, "tree_growing": new_tree_growing}

    except HTTPException:
        raise
    except Exception as e:
        print(f"施肥發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cur.close()
        conn.close()