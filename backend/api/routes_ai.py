# backend/api/routes_ai.py
import os
import json
from fastapi import APIRouter, BackgroundTasks, Cookie, Depends
from typing import Optional
from psycopg2.extras import RealDictCursor
from openai import AsyncOpenAI
from dotenv import load_dotenv

import core.database as db
from models.schemas import ChatRequest, ScaffoldRequest, AIDetectRequest
from utils.helpers import clean_json_string

from rag import get_context_for_tutor

from api.websockets import manager
from agents.reflexion_loop import reflexion_generate
from agents.prompts import SCAFFOLD_SYSTEM_PROMPT, SCAFFOLD_USER_MESSAGE
from api.dependencies import get_current_user

load_dotenv()
router = APIRouter()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# ==========================================
# 1. AI 聊天室
# ==========================================
@router.post("/api/chat")
async def chat_with_ai(req: ChatRequest, user_id: int = Depends(get_current_user)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        safe_code = req.code[:1500] + "\n...(程式碼過長已截斷)" if len(req.code) > 1500 else req.code
        safe_error = req.error_message[:1000] + "\n...(報錯過長已截斷)" if len(req.error_message) > 1000 else req.error_message
        safe_message = req.message[:500] + "..." if len(req.message) > 500 else req.message

        cur.execute("SELECT title, description, input_description, output_description FROM level WHERE level_id = %s", (req.level_id,))
        level_info = cur.fetchone()
        
        # 🌟 替換為新函數：從 tutor 區塊抓取教材
        retrieved_docs = await get_context_for_tutor(safe_message)
        safe_docs = retrieved_docs[:2000] + "\n...(知識庫過長已截斷)" if len(retrieved_docs) > 2000 else retrieved_docs
        
        system_prompt = SCAFFOLD_SYSTEM_PROMPT.format(
            safe_docs=safe_docs,
            level_title=level_info['title'] if level_info else '未知',
            level_desc=level_info['description'] if level_info else '未知',
            safe_code=safe_code,
            safe_error=safe_error if safe_error else "無明顯報錯"
        )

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
        return {"reply": "連線大腦時發生了一點小錯誤"}
    finally:
        cur.close()
        conn.close()

# ==========================================
# 2. 背景執行的 AI 反思任務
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
        
        # 🌟 替換為新函數：從 tutor 區塊抓取教材
        retrieved_docs = await get_context_for_tutor(search_query)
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
        

        await manager.send_personal_json(
            user_id, 
            {"type": "scaffold_result", "payload": ai_response_dict}
        )
        print(f"✅ [User {user_id}] Reflexion 思考完成，已推播至前端！")

    except Exception as e:
        print(f"❌ 背景 Reflexion 錯誤: {e}")
        fallback_data = {
            "question": "哎呀，大腦在編譯測試的時候稍微當機了一下 😵‍💫<br>你要不要檢查一下有沒有漏掉分號 (;)",
            "choices": [
                { "text": "A. 我立刻去檢查！", "is_correct": True, "feedback": "沒錯！找蟲也是一種訓練！" },
                { "text": "B. 放棄思考...", "is_correct": False, "feedback": "再堅持一下嘛！" }
            ]
        }
        await manager.send_personal_json(user_id, {"type": "scaffold_result", "payload": fallback_data})
    finally:
        cur.close()
        conn.close()

# ... (後面的 generate_scaffold 和 ai_detect_endpoint 維持你原本的代碼即可) ...

@router.post("/api/scaffold")
async def generate_scaffold(req: ScaffoldRequest, background_tasks: BackgroundTasks, user_id: int = Depends(get_current_user)):
    uid = str(user_id)
    safe_code = req.code[:1500]
    safe_error = req.error_message[:1000]

    background_tasks.add_task(background_reflexion_task, uid, req.level_id, safe_code, safe_error)
    return {"status": "processing", "message": "大腦正在背景深入思考並測試程式碼中..."}

@router.post("/api/ai-detect")
async def ai_detect_endpoint(req: AIDetectRequest, user_id: int = Depends(get_current_user)):
    code = req.code[:8000]
    if not code.strip():
        return {"ok": False, "error": "沒有提供程式碼"}

    # 🌟 升級 1：使用 JSON Schema 強制規範 AI 的大腦結構
    prompt = """
    你是極度精簡且專業的 C 語言程式審核助手。
    請分析以下 C 語言程式碼是否有邏輯、語法或結構上的問題（忽略單純的安全警告如 scanf 的使用）。
    
    請嚴格遵守以下規則：
    1. 不要直接給出正確的程式碼解答，必須以「引導式」的提示讓學生自己思考。
    2. 必須以 JSON 格式回傳結果。
    
    回傳的 JSON 格式必須完全符合以下結構：
    {
        "has_issue": true 或 false (代表程式碼是否有問題),
        "issues": [
            {
                "issue_type": "問題種類 (例如: 邏輯條件錯誤、語法錯誤)",
                "code_snippet": "有問題的具體程式碼片段",
                "reason": "造成問題的原因解釋",
                "hint": "給學生的引導式修改建議",
                "confidence": 95 (0-100的數字，代表你的信心程度)
            }
        ],
        "praise": "如果 has_issue 為 false，給予學生一句簡短的鼓勵"
    }
    """
    
    try:
        # 🌟 升級 2：改用 gpt-4o-mini (速度快 3 倍，價格便宜 1/10，且非常擅長輸出 JSON)
        response = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": prompt}, 
                {"role": "user", "content": code}
            ],
            max_tokens=400,
            temperature=0.2, # 降低溫度讓輸出更穩定
            response_format={"type": "json_object"} # 🌟 升級 3：鎖死 JSON 模式
        )
        
        # 取得 AI 回傳的 JSON 字串，並轉換為 Python 字典
        raw_content = response.choices[0].message.content
        ai_result = json.loads(raw_content)
        
        return {
            "ok": True, 
            "data": ai_result  # 直接回傳結構化的物件給前端
        }
    except Exception as e:
        print("❌ ai-detect 錯誤：", str(e))
        return {"ok": False, "error": "伺服器內部錯誤，請稍後重試"}
    