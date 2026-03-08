from fastapi import FastAPI, BackgroundTasks, HTTPException, Depends
from pydantic import BaseModel, EmailStr
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
from fastapi.middleware.cors import CORSMiddleware
import random
import string
from datetime import datetime, timedelta
from typing import Dict
import asyncio

from config import settings

app = FastAPI(title="穿山甲學程式 - Auth API")

# 正式環境換 Redis + TTL
verification_codes: Dict[str, dict] = {}

# 寄信設定
conf = ConnectionConfig(
    MAIL_USERNAME=settings.SMTP_USER,
    MAIL_PASSWORD=settings.SMTP_PASSWORD,
    MAIL_FROM=settings.SMTP_FROM,
    MAIL_PORT=settings.SMTP_PORT,
    MAIL_SERVER=settings.SMTP_HOST,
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
        body=f"你的驗證碼是：{code}\n有效期限 {settings.VERIFICATION_CODE_EXPIRE_MINUTES} 分鐘。\n請勿將此碼給任何人。",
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
    expire = datetime.utcnow() + timedelta(minutes=settings.VERIFICATION_CODE_EXPIRE_MINUTES)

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