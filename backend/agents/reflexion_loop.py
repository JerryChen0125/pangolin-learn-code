import os
import sys
import re
import asyncio  # 🌟 新增：引入非同步標準函式庫
from openai import AsyncOpenAI
from dotenv import load_dotenv

# 確保可以正確載入 backend 根目錄的 judge 模組
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from judge import run_c_code

load_dotenv()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def extract_c_code(text: str) -> str:
    """從 AI 的回覆中萃取出 C 語言程式碼區塊"""
    match = re.search(r'```c\n(.*?)\n```', text, re.DOTALL)
    if match:
        return match.group(1).strip()
    return ""

async def reflexion_generate(system_prompt: str, user_message: str, max_retries: int = 3) -> str:
    """
    AI 自我反思與修正迴圈 (Self-Reflection Loop)
    1. AI 產出回答與程式碼
    2. 背景偷偷呼叫 Evaluator (judge.py) 進行編譯與執行
    3. 若發生錯誤，把錯誤訊息餵給 AI 請他反思與修正
    4. 直到完美正確，或達到最大重試次數才回傳給前端
    """
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_message}
    ]

    for attempt in range(max_retries):
        # 1. 呼叫 AI 產生回覆
        response = await client.chat.completions.create(
            model="gpt-4o-mini", # 依需求可以替換成 gpt-4o 以獲得更強的除錯能力
            messages=messages,
            temperature=0.7
        )
        
        ai_reply = response.choices[0].message.content
        
        # 2. 擷取 AI 回覆中的 C 程式碼
        c_code = extract_c_code(ai_reply)
        
        # 若無程式碼，代表可能只是一般觀念問答，不需要經過編譯測試，直接回傳
        if not c_code:
            return ai_reply
            
        # 3. Evaluator：背景偷跑編譯與執行測試
        print(f"🔍 [第 {attempt + 1} 次嘗試] Evaluator 正在背景測試 AI 生成的程式碼...")
        # 🌟 核心修改：取得當前事件迴圈，並將同步的 requests 丟到背景執行緒，避免卡死伺服器
        loop = asyncio.get_running_loop()
        judge_result = await loop.run_in_executor(None, run_c_code, c_code)
        
        if judge_result["status"] == "success":
            print("✅ AI 程式碼測試完美通關！")
            return ai_reply
        else:
            # 4. Self-Reflection：發生錯誤，觸發自我反思機制
            error_output = judge_result["output"]
            print(f"❌ AI 程式碼測試失敗，啟動 Self-Reflection 反思機制...\n錯誤原因：\n{error_output}")
            
            # 將錯誤的程式碼與回答加入對話歷史
            messages.append({"role": "assistant", "content": ai_reply})
            
            # 嚴厲的教練提示詞，讓 AI 知道自己錯在哪
            reflection_prompt = (
                f"⚠️ [自我反思警告]\n"
                f"你剛剛撰寫的程式碼在編譯或執行時發生了錯誤。以下是編譯器/執行環境的錯誤輸出：\n\n"
                f"{error_output}\n\n"
                f"請分析這個錯誤發生的原因，進行自我修正，並重新輸出正確的完整 C 語言程式碼與解說。"
            )
            messages.append({"role": "user", "content": reflection_prompt})
            
    # 5. 若達到重試上限仍未解決，附上免責聲明回傳給學生
    warning_msg = "\n\n> ⚠️ **穿山甲助教提醒**：我剛剛試著在腦海中測試這段程式碼，但一直遇到編譯錯誤。請你當作參考，可能需要自己稍加修改喔！"
    return ai_reply + warning_msg