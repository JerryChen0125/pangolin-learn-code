import os
import asyncpg
import secrets
import re
from datetime import datetime, timedelta
from typing import Dict, Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks, Request, Cookie, Depends
from fastapi.responses import JSONResponse
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig

import core.database as db
from models.schemas import EmailRequest, VerifyCodeRequest
from utils.helpers import generate_code
from api.dependencies import get_current_user, hash_session_token

router = APIRouter()
verification_codes: Dict[str, dict] = {}

COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

# 寄信設定
conf = ConnectionConfig(
    MAIL_USERNAME=os.getenv("SMTP_USER", "default_user"),
    MAIL_PASSWORD=os.getenv("SMTP_PASSWORD", "default_password"),
    MAIL_FROM=os.getenv("SMTP_FROM", "default@example.com"),
    MAIL_FROM_NAME=os.getenv("SMTP_FROM_NAME", "穿山甲陪你學程式"),
    MAIL_PORT=int(os.getenv("SMTP_PORT", 587)),
    MAIL_SERVER=os.getenv("SMTP_HOST", "smtp.example.com"),
    MAIL_STARTTLS=True,
    MAIL_SSL_TLS=False,
    TEMPLATE_FOLDER=None,
)

async def send_verification_email(email: str, code: str):
    message = MessageSchema(
        subject="穿山甲學程式 - 密碼重設驗證碼",
        recipients=[email],
        body=f"你的驗證碼是：{code}\n有效期限 {db.VERIFICATION_CODE_EXPIRE_MINUTES} 分鐘。\n請勿將此碼給任何人。",
        subtype="plain"
    )
    fm = FastMail(conf)
    try:
        await fm.send_message(message)
    except Exception as e:
        print(f"寄信失敗: {e}")
        raise HTTPException(status_code=500, detail="寄信失敗，請稍後再試")

@router.post("/api/forgot-password/request")
async def request_verification_code(request: EmailRequest, background_tasks: BackgroundTasks):
    email = request.email.lower()
    code = generate_code()
    expire = datetime.utcnow() + timedelta(minutes=db.VERIFICATION_CODE_EXPIRE_MINUTES)
    verification_codes[email] = {"code": code, "expire": expire}
    background_tasks.add_task(send_verification_email, email, code)
    return {"message": "驗證碼已寄出，請檢查信箱", "email": email}

@router.post("/api/forgot-password/reset")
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

    # 關鍵修復：把新密碼確實寫入資料庫
    pool = await db.get_async_db_connection()
    try:
        async with pool.acquire() as conn:
            user_id = await conn.fetchval(
                """
                UPDATE users
                SET password = $1
                WHERE email = $2
                RETURNING user_id
                """,
                request.new_password,
                email
            )

            if not user_id:
                raise HTTPException(
                    status_code=404,
                    detail="找不到此信箱對應的帳號"
                )

            # 密碼重設後，強制所有裝置重新登入
            await conn.execute(
                "DELETE FROM user_sessions WHERE user_id = $1",
                user_id
            )
                
    except HTTPException:
        raise
    except Exception as e:
        print(f"密碼更新發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="資料庫更新失敗，請稍後再試")

    print(f"密碼重設成功！email: {email}")
    del verification_codes[email]
    return {"message": "密碼已成功重設，請重新登入"}

@router.post("/api/register")
async def register_user(request: Request):
    try:
        data = await request.json()
    except:
        try:
            form_data = await request.form()
            data = dict(form_data)
        except:
            data = {}
            
    actual_username = data.get("username") or data.get("account") or data.get("name")
    actual_password = data.get("password") or data.get("pwd")
    raw_email = data.get("email") or data.get("mail")
    actual_email = raw_email if raw_email and str(raw_email).strip() != "" else None

    if not actual_username or not actual_password:
        raise HTTPException(status_code=400, detail="請提供帳號名稱與密碼")

    # 嚴格檢查密碼長度
    if len(actual_password) < 6:
        raise HTTPException(status_code=400, detail="密碼長度必須至少為 6 個字元")

    # 嚴格檢查信箱格式
    if actual_email:
        email_regex = r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$"
        if not re.match(email_regex, actual_email):
            raise HTTPException(status_code=400, detail="電子信箱格式不正確")

    #  修改：取得連線池
    pool = await db.get_async_db_connection()
    try:
        #  修改：使用連線池借用機制
        async with pool.acquire() as conn:
            if actual_email:
                query = "SELECT username, email FROM users WHERE username = $1 OR email = $2;"
                existing_user = await conn.fetchrow(query, actual_username, actual_email)
            else:
                query = "SELECT username FROM users WHERE username = $1;"
                existing_user = await conn.fetchrow(query, actual_username)

            if existing_user:
                if existing_user["username"] == actual_username:
                    raise HTTPException(status_code=400, detail="此帳號已被使用")
                else:
                    raise HTTPException(status_code=400, detail="此信箱已註冊過")

            await conn.execute(
                "INSERT INTO users (username, email, password, usertype, own_crystal, total_petals, fertilizer, tree_growing) VALUES ($1, $2, $3, 'user', 0, 0, 0, 0);",
                actual_username, actual_email, actual_password
            )
        return {"success": True, "message": "註冊成功！", "redirect": "/login.html"}
    except HTTPException:
        raise 
    except Exception as e:
        print(f"註冊發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器內部錯誤，請稍後再試")

@router.post("/api/login")
async def login_user(request: Request):
    try:
        data = await request.json()
    except:
        try:
            form_data = await request.form()
            data = dict(form_data)
        except:
            data = {}

    identifier = data.get("account") or data.get("email") or data.get("username")
    password = data.get("password") or data.get("pwd")

    if not identifier or not password:
        raise HTTPException(status_code=400, detail="請提供帳號或信箱，以及密碼")

    #  修改：取得連線池
    pool = await db.get_async_db_connection()
    try:
        #  修改：使用連線池借用機制
        async with pool.acquire() as conn:
            query = "SELECT user_id, username, email, usertype FROM users WHERE (username = $1 OR email = $1) AND password = $2;"
            user = await conn.fetchrow(query, identifier, password)

        if user:
            role = user["usertype"]
            target_url = "/admindashboard.html" if role == "admin" else "/levels.html"

            # 建立高強度隨機 Session Token
            session_token = secrets.token_urlsafe(48)
            session_hash = hash_session_token(session_token)

            async with pool.acquire() as conn:
                # 順便清掉過期 Session
                await conn.execute(
                    "DELETE FROM user_sessions WHERE expires_at <= NOW()"
                )

                await conn.execute(
                    """
                    INSERT INTO user_sessions (
                        session_hash,
                        user_id,
                        expires_at
                    )
                    VALUES (
                        $1,
                        $2,
                        NOW() + INTERVAL '7 days'
                    )
                    """,
                    session_hash,
                    user["user_id"]
                )

            response = JSONResponse(content={
                "success": True,
                "message": "登入成功！",
                "redirect": target_url,
                "user": dict(user)
            })

            response.set_cookie(
                key="session_id",
                value=session_token,
                path="/",
                max_age=7 * 24 * 3600,
                httponly=True,
                samesite="lax",
                secure=COOKIE_SECURE
            )

            # 清掉舊版 Cookie
            response.delete_cookie("user_id", path="/")
            response.delete_cookie("usertype", path="/")

            return response
        else:
            raise HTTPException(status_code=401, detail="帳號、信箱或密碼錯誤")
    except HTTPException:
        raise
    except Exception as e:
        print(f"登入發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器內部錯誤，請稍後再試")

@router.post("/api/logout")
async def logout_user(request: Request):
    session_token = request.cookies.get("session_id")

    if session_token:
        session_hash = hash_session_token(session_token)
        pool = await db.get_async_db_connection()

        async with pool.acquire() as conn:
            await conn.execute(
                """
                DELETE FROM user_sessions
                WHERE session_hash = $1
                """,
                session_hash
            )

    response = JSONResponse(content={
        "success": True,
        "message": "登出成功！",
        "redirect": "/index.html"
    })

    response.delete_cookie(
        key="session_id",
        path="/"
    )

    # 清除舊版本可能殘留的 Cookie
    response.delete_cookie("user_id", path="/")
    response.delete_cookie("usertype", path="/")

    return response

@router.get("/api/user/profile")
async def get_user_profile(user_id: int = Depends(get_current_user)):
    #  修改：取得連線池
    pool = await db.get_async_db_connection()
    
    try:
        #  修改：使用連線池借用機制，並移除舊的 finally 關閉區塊
        async with pool.acquire() as conn:
            #  修正點：補上 created_at 欄位，並對齊前端的 key 名稱 (created)
            query = """
                SELECT user_id,username, email, total_petals, own_crystal, fertilizer, 
                       created_at AS created 
            FROM users 
            WHERE user_id = $1
            """
            user_data = await conn.fetchrow(query, user_id)
            
            if not user_data:
                raise HTTPException(status_code=404, detail="找不到使用者")
                
            # 將 Record 物件轉換為字典回傳
            return dict(user_data)
            
    except HTTPException:
        raise
    except Exception as e:
        print(f"取得個人資料錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器連線失敗")

@router.post("/api/user/fertilize")
async def use_fertilizer(user_id: int = Depends(get_current_user)):
    pool = await db.get_async_db_connection()
    try:
        uid = user_id
        async with pool.acquire() as conn:
            row = await conn.fetchrow("SELECT fertilizer, tree_growing FROM users WHERE user_id = $1;", uid)
            
            if not row:
                raise HTTPException(status_code=404, detail="找不到使用者資料")
                
            fertilizer_count = row.get("fertilizer") or 0
            tree_growing_count = row.get("tree_growing") or 0
            
            if fertilizer_count <= 0:
                raise HTTPException(status_code=400, detail="肥料不足")
            if tree_growing_count >= 140:
                raise HTTPException(status_code=400, detail="櫻花樹已經達到最大階段")

            new_fertilizer = fertilizer_count - 1
            new_tree_growing = tree_growing_count + 1

            await conn.execute(
                "UPDATE users SET fertilizer = $1, tree_growing = $2 WHERE user_id = $3;",
                new_fertilizer, new_tree_growing, uid
            )
            
            return {"success": True, "fertilizer": new_fertilizer, "tree_growing": new_tree_growing}
    except HTTPException:
        raise
    except Exception as e:
        print(f"施肥錯誤: {e}")
        raise HTTPException(status_code=500, detail="施肥失敗")

@router.get("/api/user/petals")
async def get_user_petals(user_id: int = Depends(get_current_user)):
    #  修改：取得連線池
    pool = await db.get_async_db_connection()
    try:
        uid = user_id
        #  修改：使用連線池借用機制
        async with pool.acquire() as conn:
            query = "SELECT total_petals, own_crystal, fertilizer, tree_growing FROM users WHERE user_id = $1;"
            row = await conn.fetchrow(query, uid)

        if row:
            return {
                "total_petals": row["total_petals"] if row["total_petals"] is not None else 0,
                "own_crystal": row["own_crystal"] if row["own_crystal"] is not None else 0,
                "fertilizer": row["fertilizer"] if row["fertilizer"] else 0,
                "tree_growing": row["tree_growing"] if row["tree_growing"] else 0,
            }
        else:
            return {"total_petals": 0, "own_crystal": 0}
    except Exception as e:
        print(f"取得使用者花瓣和礦石數發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))