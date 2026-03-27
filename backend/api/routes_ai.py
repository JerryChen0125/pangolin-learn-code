# backend/api/routes_ai.py
import os
import json
from fastapi import APIRouter, BackgroundTasks, Cookie
from typing import Optional
from psycopg2.extras import RealDictCursor
from openai import AsyncOpenAI
from dotenv import load_dotenv

import core.database as db
from models.schemas import ChatRequest, ScaffoldRequest, AIDetectRequest
from utils.helpers import clean_json_string
from rag import retrieve_knowledge_vector

# 🌟 引入你的 WebSocket 管理員與 AI 反思大腦
from api.websockets import manager
from agents.reflexion_loop import reflexion_generate
from agents.prompts import SCAFFOLD_SYSTEM_PROMPT, SCAFFOLD_USER_MESSAGE

load_dotenv()
router = APIRouter()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# ==========================================
# 1. AI 聊天室 (保留你原本的邏輯)
# ==========================================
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

# ==========================================
# 2. 背景執行的 AI 反思任務 (The Background Worker)
# ==========================================
async def background_reflexion_task(user_id: str, level_id: int, safe_code: str, safe_error: str):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        cur.execute("SELECT title, description FROM level WHERE level_id = %s", (level_id,))
        level_info = cur.fetchone()
        
        level_title = level_info['title'] if level_info else '未知題目'
        level_desc = level_info['description'] if level_info else '未知題目描述'
        
        search_query = safe_error if safe_error else "C語言 基礎 語法 迴圈"
        retrieved_docs = await retrieve_knowledge_vector(search_query)
        safe_docs = retrieved_docs[:2000]

        formatted_system_prompt = SCAFFOLD_SYSTEM_PROMPT.format(
            level_title=level_title, level_desc=level_desc, safe_docs=safe_docs
        )
        formatted_user_message = SCAFFOLD_USER_MESSAGE.format(
            safe_code=safe_code, safe_error=safe_error
        )

        print(f"⚡ [User {user_id}] 背景啟動 Reflexion 內部測試迴圈...")
        
        ai_raw_reply = await reflexion_generate(
            system_prompt=formatted_system_prompt,
            user_message=formatted_user_message,
            max_retries=3
        )
        
        cleaned_content = clean_json_string(ai_raw_reply)
        ai_response_dict = json.loads(cleaned_content)
        
        if "js_simulator_code" not in ai_response_dict:
            ai_response_dict["js_simulator_code"] = ""

        await manager.send_personal_json(
            user_id, 
            {"type": "scaffold_result", "payload": ai_response_dict}
        )
        print(f"✅ [User {user_id}] Reflexion 思考完成，已推播至前端！")

    except Exception as e:
        print(f"❌ 背景 Reflexion 錯誤: {e}")
        fallback_data = {
            "question": "哎呀，大腦在編譯測試的時候稍微當機了一下 😵‍💫<br>你要不要檢查一下有沒有漏掉分號 (;)",
            "js_simulator_code": "",
            "choices": [
                { "text": "A. 我立刻去檢查！", "is_correct": True, "feedback": "沒錯！找蟲也是一種訓練！" },
                { "text": "B. 放棄思考...", "is_correct": False, "feedback": "再堅持一下嘛！" }
            ]
        }
        await manager.send_personal_json(user_id, {"type": "scaffold_result", "payload": fallback_data})
    finally:
        cur.close()
        conn.close()

# ==========================================
# 3. 觸發 AI 反思的 API 路由 (Scaffold)
# ==========================================
@router.post("/api/scaffold")
async def generate_scaffold(req: ScaffoldRequest, background_tasks: BackgroundTasks, user_id: Optional[str] = Cookie(None)):
    uid = str(user_id) if user_id else str(db.CURRENT_LOGGED_IN_USER)
    safe_code = req.code[:1500]
    safe_error = req.error_message[:1000]

    background_tasks.add_task(background_reflexion_task, uid, req.level_id, safe_code, safe_error)
    
    return {"status": "processing", "message": "大腦正在背景深入思考並測試程式碼中..."}

# ==========================================
# 4. AI 即時語法偵測 (Linting / 抓蟲)
# ==========================================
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