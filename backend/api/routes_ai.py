# backend/api/routes_ai.py
import os
import json
import asyncio
import random
from fastapi import APIRouter, BackgroundTasks, Cookie, Depends
from typing import Optional
from openai import AsyncOpenAI
from dotenv import load_dotenv
from judge import lint_c_code

import core.database as db
from models.schemas import ChatRequest, ScaffoldRequest, AIDetectRequest
from utils.helpers import clean_json_string

from rag import get_context_for_tutor

from api.websockets import manager
from agents.reflexion_loop import reflexion_generate
from agents.prompts import SCAFFOLD_SYSTEM_PROMPT, SCAFFOLD_USER_MESSAGE, CHAT_SYSTEM_PROMPT
from api.dependencies import get_current_user

load_dotenv()
router = APIRouter()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

# ==========================================
# 1. AI 聊天室
# ==========================================
@router.post("/api/chat")
async def chat_with_ai(req: ChatRequest, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()

    try:
        # 防呆保護：確保變數為 None 時不會讓 len() 崩潰
        safe_code = (
            req.code[:1500] + "\n...(程式碼過長已截斷)"
            if req.code and len(req.code) > 1500
            else (req.code or "")
        )

        # Lint 不需要 DB，不占用 connection
        lint_result = await asyncio.to_thread(
            lint_c_code,
            req.code or ""
        )

        current_error = (
            lint_result.get("error_message", "")
            if lint_result.get("status") == "error"
            else ""
        )

        safe_error = (
            current_error[:1000] + "\n...(報錯過長已截斷)"
            if len(current_error) > 1000
            else current_error
        )

        safe_message = (
            req.message[:500] + "\n...(提問過長已截斷)"
            if req.message and len(req.message) > 500
            else (req.message or "")
        )

        # 只在查詢關卡資料時取得 connection
        async with pool.acquire() as conn:
            level_info = await conn.fetchrow(
                "SELECT title, description, input_description, output_description FROM level WHERE level_id = $1",
                req.level_id
            )

        # 到這裡 DB connection 已經歸還 pool

        # 組合 RAG 搜尋上下文
        recent_user_messages = []

        if req.history:
            for msg in req.history[-4:]:
                if msg.role == "user" and msg.content:
                    recent_user_messages.append(msg.content[:200])

        recent_context = "\n".join(recent_user_messages[-2:])

        rag_query = f"""
        關卡主題：{level_info['title'] if level_info else ''}
        題目內容：{level_info['description'] if level_info else ''}
        近期學生提問：
        {recent_context}
        目前學生問題：
        {safe_message}
        """.strip()

        if safe_error:
            rag_query += f"\n編譯訊息：{safe_error[:300]}"

        # 檢索教材，不占用 DB connection
        retrieved_docs = await get_context_for_tutor(
            rag_query,
            n_results=3,
            n_recall=15,
            feature_name="AI 聊天室"
        )

        safe_docs = (
            retrieved_docs[:2000] + "\n...(知識庫過長已截斷)"
            if retrieved_docs and len(retrieved_docs) > 2000
            else (retrieved_docs or "")
        )
        
        # 改用專為聊天室設計的 CHAT_SYSTEM_PROMPT
        system_prompt = CHAT_SYSTEM_PROMPT.format(
            safe_docs=safe_docs,
            level_title=level_info['title'] if level_info else '未知',
            level_desc=level_info['description'] if level_info else '未知',
            safe_code=safe_code,
            safe_error=safe_error if safe_error else "無明顯報錯"
        )

        messages = [{"role": "system", "content": system_prompt}]
        
        # 確保 history 不是 None
        if req.history:
            for msg in req.history[-8:]:
                if msg.content:
                    messages.append({
                        "role": msg.role,
                        "content": msg.content[:500]
                    })
            
        messages.append({
            "role": "user",
            "content": safe_message
        })

        # OpenAI 呼叫期間不占用 DB connection
        response = await client.chat.completions.create(
            model="gpt-5.4-mini",
            messages=messages,
            temperature=0.7,
            response_format={"type": "json_object"}
        )
        
        raw_content = response.choices[0].message.content
        total_tokens = response.usage.total_tokens if response.usage else 0

        # 解析 AI 回傳的 JSON
        try:
            cleaned_content = clean_json_string(raw_content)
            parsed_data = json.loads(cleaned_content)

            reply_text = parsed_data.get(
                "reply",
                parsed_data.get(
                    "message",
                    parsed_data.get(
                        "answer",
                        "我收到你的訊息了！"
                    )
                )
            )

        except Exception as json_err:
            print(f"JSON 解析失敗: {json_err}")
            return {
                "reply": "穿山甲有點錯亂，請換個方式再問一次看看！"
            }

        # 只有真正寫入聊天紀錄時才重新取得 connection
        async with pool.acquire() as conn:
            # 玩家提問與 AI 回覆必須一起寫入成功
            async with conn.transaction():
                await conn.execute(
                    """
                    INSERT INTO ai_chat (
                        user_id, level_id, session_id,
                        role, message, trigger_event,
                        token_use, is_visible
                    )
                    VALUES (
                        $1, $2, $3,
                        'user', $4, 'user_ask',
                        0, TRUE
                    )
                    """,
                    user_id,
                    req.level_id,
                    req.session_id,
                    safe_message
                )

                await conn.execute(
                    """
                    INSERT INTO ai_chat (
                        user_id, level_id, session_id,
                        role, message, trigger_event,
                        token_use, is_visible,
                        code_snapshot, ai_seen_code, ai_seen_error
                    )
                    VALUES (
                        $1, $2, $3,
                        'ai', $4, 'user_ask',
                        $5, TRUE, $6, $7, $8
                    )
                    """,
                    user_id,
                    req.level_id,
                    req.session_id,
                    reply_text,
                    total_tokens,
                    req.code or "",
                    safe_code,
                    safe_error
                )

        return {"reply": reply_text}
            
    except Exception as e:
        print(f"AI Error Trace: {e}")
        return {"reply": "AI 服務發生錯誤，請稍後再試。"}


# ==========================================
# 讀取歷史聊天紀錄 API (只抓取 is_visible = TRUE)
# ==========================================
@router.get("/api/chat/history/{level_id}/{session_id}")
async def get_chat_history(level_id: int, session_id: str, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()

    try:
        async with pool.acquire() as conn:
            # 只撈出未被軟刪除的紀錄
            query = """
                SELECT role, message 
                FROM ai_chat 
                WHERE user_id = $1 AND level_id = $2 AND session_id = $3 AND is_visible = TRUE
                ORDER BY chat_at ASC
            """

            rows = await conn.fetch(
                query,
                user_id,
                level_id,
                session_id
            )

            return {
                "history": [
                    {
                        "role": row["role"],
                        "content": row["message"]
                    }
                    for row in rows
                ]
            }

    except Exception as e:
        print(f"讀取對話紀錄失敗: {e}")
        return {"history": []}


# ==========================================
# 清空聊天紀錄 API (軟刪除 Soft Delete)
# ==========================================
@router.delete("/api/chat/history/{level_id}/{session_id}")
async def clear_chat_history(level_id: int, session_id: str, user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()

    try:
        async with pool.acquire() as conn:
            # 執行軟刪除，將資料庫中的狀態改為隱藏，而非 DROP 掉資料
            await conn.execute(
                "UPDATE ai_chat SET is_visible = FALSE WHERE user_id = $1 AND level_id = $2 AND session_id = $3",
                user_id,
                level_id,
                session_id
            )

            return {"success": True}

    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


# ==========================================
# 2. 背景執行的 AI 反思任務
# ==========================================
async def background_reflexion_task(user_id: str, level_id: int, safe_code: str, safe_error: str):
    pool = await db.get_async_db_connection()

    try:
        # 只在查詢關卡資料時取得 connection
        async with pool.acquire() as conn:
            level_info = await conn.fetchrow(
                "SELECT title, description FROM level WHERE level_id = $1",
                level_id
            )

        # 到這裡 DB connection 已經歸還 pool
        level_title = level_info['title'] if level_info else '未知題目'
        level_desc = level_info['description'] if level_info else '未知題目描述'
        
        search_query = safe_error if safe_error else "C語言 基礎 語法 迴圈"

        # RAG 不占用 DB connection
        retrieved_docs = await get_context_for_tutor(
            search_query,
            feature_name=" 背景任務"
        )

        safe_docs = retrieved_docs[:2000]

        formatted_system_prompt = SCAFFOLD_SYSTEM_PROMPT.format(
            level_title=level_title,
            level_desc=level_desc,
            safe_docs=safe_docs
        )

        formatted_user_message = SCAFFOLD_USER_MESSAGE.format(
            safe_code=safe_code,
            safe_error=safe_error
        )

        print(f"⚡ [User {user_id}] 背景啟動 Reflexion 內部測試迴圈...")
        
        # Reflexion 可能包含多次 AI / Judge，
        # 整段期間都不占用這裡的 DB connection
        ai_raw_reply = await reflexion_generate(
            system_prompt=formatted_system_prompt,
            user_message=formatted_user_message,
            user_id=int(user_id),
            level_id=level_id,
            max_retries=3
        )
        
        cleaned_content = clean_json_string(ai_raw_reply)
        ai_response_dict = json.loads(cleaned_content)

        # 隨機排列選項位置，is_correct 與 feedback 會跟著選項一起移動
        choices = ai_response_dict.get("choices", [])

        if isinstance(choices, list) and len(choices) == 2:
            random.shuffle(choices)
            ai_response_dict["choices"] = choices

        await manager.send_personal_json(
            user_id,
            {"type": "scaffold_result", "payload": ai_response_dict}
        )

        print(f"✅ [User {user_id}] Reflexion 思考完成，已推播至前端！")

    except Exception as e:
        print(f"❌ 背景 Reflexion 錯誤: {e}")

        # 發生錯誤時送保底結果，解除前端 95% 卡死狀態
        fallback_payload = {
            "question": "穿山甲的大腦在進行深度思考時不小心打結了 😵‍💫<br>請直接去左側的「AI 聊天記錄」發問，或是稍後再試一次！",
            "choices": []
        }

        try:
            await manager.send_personal_json(
                user_id,
                {
                    "type": "scaffold_result",
                    "payload": fallback_payload
                }
            )
        except Exception as ws_err:
            print(f"⚠️ 保底訊息推播失敗: {ws_err}")


@router.post("/api/scaffold")
async def generate_scaffold(req: ScaffoldRequest, background_tasks: BackgroundTasks, user_id: int = Depends(get_current_user)):
    uid = str(user_id)
    safe_code = req.code[:1500]
    safe_error = req.error_message[:1000]

    background_tasks.add_task(
        background_reflexion_task,
        uid,
        req.level_id,
        safe_code,
        safe_error
    )

    return {
        "status": "processing",
        "message": "大腦正在背景深入思考並測試程式碼中..."
    }


@router.post("/api/ai-detect")
async def ai_detect_endpoint(req: AIDetectRequest, user_id: int = Depends(get_current_user)):
    code = req.code[:8000]

    if not code.strip():
        return {
            "ok": False,
            "error": "沒有提供程式碼"
        }

    # 取得目前關卡資訊，讓 AI 能依照題目要求判斷程式碼
    pool = await db.get_async_db_connection()

    async with pool.acquire() as conn:
        level_info = await conn.fetchrow(
            """
            SELECT title, description
            FROM level
            WHERE level_id = $1
            """,
            req.level_id
        )

    level_title = level_info["title"] if level_info else "未知題目"
    level_desc = level_info["description"] if level_info else "未知題目描述"

    prompt = f"""
    你是極度精簡且專業的 C 語言程式審核助手。

    【目前關卡】
    關卡名稱：{level_title}
    題目要求：{level_desc}

    【分析任務】
    請根據「目前關卡的題目要求」分析學生程式碼是否有邏輯、語法或結構上的問題。
    分析時必須優先考慮題目刻意要求學生完成、實驗或觀察的行為，
    不要因為一般程式設計最佳實務，而把題目本身要求的行為誤判為錯誤。

    如果某段程式碼雖然在一般情況下值得注意，但正是題目要求學生觀察的內容，
    則不應將它判定為錯誤。

    忽略單純的安全警告，例如 scanf 的使用。
    
    請嚴格遵守以下規則：
    1. 不要直接給出正確的程式碼解答，必須以「引導式」的提示讓學生自己思考。
    2. 必須以 JSON 格式回傳結果。
    
    回傳的 JSON 格式必須完全符合以下結構：
    {{
        "has_issue": true 或 false (代表程式碼是否有問題),
        "issues": [
            {{
                "issue_type": "問題種類 (例如: 邏輯條件錯誤、語法錯誤)",
                "code_snippet": "有問題的具體程式碼片段",
                "reason": "造成問題的原因解釋",
                "hint": "給學生的引導式修改建議",
                "confidence": 95 (0-100的數字，代表你的信心程度)
            }}
        ],
        "praise": "如果 has_issue 為 false，給予學生一句簡短的鼓勵"
    }}
    """
    
    try:
        response = await client.chat.completions.create(
            model="gpt-5.4-mini",
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": code}
            ],
            max_completion_tokens=800,
            temperature=0.2,  # 降低溫度讓輸出更穩定
            response_format={"type": "json_object"}  # 鎖死 JSON 模式
        )
        
        # 取得 AI 回傳的 JSON 字串，並轉換為 Python 字典
        raw_content = response.choices[0].message.content
        ai_result = json.loads(raw_content)
        
        # ==========================================
        # 新增：Token 消耗紀錄
        # ==========================================
        total_tokens = response.usage.total_tokens if response.usage else 0
        
        try:
            pool = await db.get_async_db_connection()

            async with pool.acquire() as conn:
                await conn.execute(
                    "INSERT INTO api_token_logs (user_id, level_id, feature_name, model_used, total_tokens) VALUES ($1, $2, $3, $4, $5)",
                    user_id,
                    req.level_id,
                    "ai_detect",
                    "gpt-5.4-mini",
                    total_tokens
                )

        except Exception as db_err:
            print(f"⚠️ Token 紀錄寫入失敗 (AI Detect): {db_err}")

        # ==========================================
        
        return {
            "ok": True,
            "data": ai_result
        }

    except Exception as e:
        print("❌ ai-detect 錯誤：", str(e))

        return {
            "ok": False,
            "error": "伺服器內部錯誤，請稍後重試"
        }