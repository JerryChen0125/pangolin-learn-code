import os
import json
from fastapi import APIRouter
from psycopg2.extras import RealDictCursor
from openai import AsyncOpenAI
from dotenv import load_dotenv

import core.database as db
from models.schemas import ChatRequest, ScaffoldRequest, AIDetectRequest
from utils.helpers import clean_json_string
from rag import retrieve_knowledge_vector

load_dotenv()
router = APIRouter()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

@router.post("/api/chat")
async def chat_with_ai(req: ChatRequest):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        safe_code = req.code[:1500] + "\n...(程式碼過長已截斷)" if len(req.code) > 1500 else req.code
        safe_error = req.error_message[:1000] + "\n...(報錯過長已截斷)" if len(req.error_message) > 1000 else req.error_message
        safe_message = req.message[:500] + "..." if len(req.message) > 500 else req.message

        cur.execute("SELECT title, description, input_description, output_description FROM level WHERE level_id = %s", (req.level_id,))
        level_info = cur.fetchone()
        
        retrieved_docs = await retrieve_knowledge_vector(safe_message)
        safe_docs = retrieved_docs[:2000] + "\n...(知識庫過長已截斷)" if len(retrieved_docs) > 2000 else retrieved_docs
        
        system_prompt = f"""
        你是一位名叫「穿山甲助教」的 C 語言程式導師。個性溫和、會用可愛語氣說話。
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
        
        raw_content = response.choices[0].message.content
        cleaned_content = clean_json_string(raw_content)
        return json.loads(cleaned_content)
        
    except Exception as e:
        print(f"AI Error Trace: {e}")
        return {"reply": "連線大腦時發生了一點小錯誤", "js_simulator_code": ""}
    finally:
        cur.close()
        conn.close()

@router.post("/api/scaffold")
async def generate_scaffold(req: ScaffoldRequest):
    conn = db.get_db_connection()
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
    
    retrieved_docs = await retrieve_knowledge_vector(search_query)
    safe_docs = retrieved_docs[:2000] + "\n...(知識庫過長已截斷)" if len(retrieved_docs) > 2000 else retrieved_docs

    prompt = f"""你是一個專業且充滿耐心的 C 語言程式教學助教（一隻名叫快樂穿山甲的吉祥物）。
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
請「必須」且「只能」以純 JSON 格式回傳，絕對不要加上任何 Markdown 標記。格式必須如下：
{{
    "question": "（結合教材觀念，點出程式碼哪裡怪怪的，若偏題請溫柔提醒，語氣活潑）",
    "js_simulator_code": "",
    "loop_info": {{ "condition": "i < 3", "body": "sum = sum + i" }},
    "choices": [
        {{ "text": "A. ...", "is_correct": false, "feedback": "..." }},
        {{ "text": "B. ...", "is_correct": true, "feedback": "..." }}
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
    
        raw_content = response.choices[0].message.content
        cleaned_content = clean_json_string(raw_content)
        ai_response_dict = json.loads(cleaned_content)
        
        if "js_simulator_code" not in ai_response_dict:
            ai_response_dict["js_simulator_code"] = ""
            
        return ai_response_dict
    
    except Exception as e:
        print(f"Scaffold Error: {e}")
        return {
            "question": "哎呀，我的大腦剛才稍微當機了一下 😵‍💫<br>你要不要檢查一下每一行的結尾？",
            "js_simulator_code": "",
            "choices": [
                { "text": "A. 我去檢查看看有沒有漏掉分號 (;)", "is_correct": True, "feedback": "沒錯！" },
                { "text": "B. 我覺得程式碼很完美", "is_correct": False, "feedback": "再仔細看一下嘛！" }
            ]
        }

@router.post("/api/ai-detect")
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