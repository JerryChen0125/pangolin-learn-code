import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from openai import AsyncOpenAI  # 🌟 改用非同步客戶端
from judge import run_c_code

load_dotenv()

app = FastAPI()

# CORS 設定
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 🌟 初始化非同步大腦
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

class JudgeRequest(BaseModel):
    code: str

class ChatRequest(BaseModel):
    message: str

@app.post("/api/judge")
async def judge_code(req: JudgeRequest):
    # 判題引擎通常是 CPU 密集，我們直接呼叫即可
    result = run_c_code(req.code)
    return result

@app.post("/api/chat")
async def chat_with_ai(req: ChatRequest):
    try:
        # 🌟 使用 await 調用，這樣才不會卡住 FastAPI 的 Event Loop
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
        # 這裡會印出真正的報錯原因到 Docker 日誌裡
        print(f"AI Error Trace: {e}")
        raise HTTPException(status_code=500, detail=str(e))