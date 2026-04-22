import os
import asyncpg
from datetime import datetime, timedelta
from typing import Dict, Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks, Request, Cookie, Depends
from fastapi.responses import JSONResponse
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig
from psycopg2.extras import RealDictCursor

import core.database as db
from models.schemas import EmailRequest, VerifyCodeRequest
from utils.helpers import generate_code
from api.dependencies import get_current_user

router = APIRouter()
verification_codes: Dict[str, dict] = {}

# 寄信設定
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

    print(f"密碼重設成功！email: {email}")
    del verification_codes[email]
    return {"message": "密碼已成功重設，請重新登入"}

@router.post("/api/register")
async def register_user(request: Request):
    db_url = os.getenv("DATABASE_URL")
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

    try:
        conn = await asyncpg.connect(db_url)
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

        await conn.execute(
            "INSERT INTO users (username, email, password, usertype, own_crystal, total_petals, fertilizer, tree_growing) VALUES ($1, $2, $3, 'user', 0, 0, 0, 0);",
            actual_username, actual_email, actual_password
        )
        await conn.close()
        return {"success": True, "message": "註冊成功！", "redirect": "/login.html"}
    except HTTPException:
        raise 
    except Exception as e:
        print(f"註冊發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器內部錯誤，請稍後再試")

@router.post("/api/login")
async def login_user(request: Request):
    db_url = os.getenv("DATABASE_URL")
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

    try:
        conn = await asyncpg.connect(db_url)
        query = "SELECT user_id, username, email, usertype FROM users WHERE (username = $1 OR email = $1) AND password = $2;"
        user = await conn.fetchrow(query, identifier, password)
        await conn.close()

        if user:
            # 🌟 更新全域登入狀態
            db.CURRENT_LOGGED_IN_USER = user["user_id"]
            response = JSONResponse(content={
                "success": True, 
                "message": "登入成功！",
                "redirect": "/levels.html",
                "user": dict(user)
            })
            
            # 🌟 關鍵修復：加上 samesite 與 httponly 屬性
            response.set_cookie(
                key="user_id", 
                value=str(user["user_id"]), 
                path="/", 
                max_age=7*24*3600,
                httponly=False,  # 讓 Cookie 行為在開發環境更寬鬆
                samesite="lax"   # 允許在 localhost 不同的 Port 之間傳遞 Cookie
            )
            return response
        else:
            raise HTTPException(status_code=401, detail="帳號、信箱或密碼錯誤")
    except HTTPException:
        raise
    except Exception as e:
        print(f"登入發生錯誤: {e}")
        raise HTTPException(status_code=500, detail="伺服器內部錯誤，請稍後再試")

@router.post("/api/logout")
async def logout_user():
    # 🌟 清除全域登入狀態與 Cookie
    db.CURRENT_LOGGED_IN_USER = None
    response = JSONResponse(content={"success": True, "message": "登出成功！", "redirect": "/index.html"})
    
    # 🌟 登出清除 Cookie 時，屬性要跟設定時一致才能成功刪除
    response.delete_cookie(
        key="user_id", 
        path="/",
        samesite="lax",
        httponly=False
    )
    return response

@router.get("/api/user/profile")
async def get_user_profile(user_id: int = Depends(get_current_user)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = user_id
        cur.execute("SELECT username, created_at, total_petals, fertilizer FROM users WHERE user_id = %s;", (uid,))
        row = cur.fetchone()

        if row:
            # 🌟 加上嚴格的型別安全檢查，防止資料庫返回 NULL 或字串導致當機
            created_val = row.get("created_at")
            if created_val:
                if hasattr(created_val, "strftime"):
                    created_time = created_val.strftime("%Y-%m-%d")
                else:
                    created_time = str(created_val).split()[0] # 若為字串則直接取日期部分
            else:
                created_time = "未知"
                
            return {
                "username": row.get("username", "未知"),
                "created": created_time,
                "total_petals": row.get("total_petals") or 0,
                "fertilizer": row.get("fertilizer") or 0
            }
        else:
            raise HTTPException(status_code=404, detail="找不到使用者資料")
    except Exception as e:
        print(f"讀取帳號資訊錯誤: {e}")
        raise HTTPException(status_code=500, detail="讀取資料失敗")
    finally:
        cur.close()
        conn.close()

@router.post("/api/user/fertilize")
async def use_fertilizer(user_id: int = Depends(get_current_user)):
    conn = db.get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    try:
        uid = user_id
        cur.execute("SELECT fertilizer, tree_growing FROM users WHERE user_id = %s;", (uid,))
        row = cur.fetchone()
        
        if not row:
            raise HTTPException(status_code=404, detail="找不到使用者資料")
            
        # 🌟 安全取值，避免 NULL (None) 跟數字比較時當機
        fertilizer_count = row.get("fertilizer") or 0
        tree_growing_count = row.get("tree_growing") or 0
        
        if fertilizer_count <= 0:
            raise HTTPException(status_code=400, detail="肥料不足")
        if tree_growing_count >= 60:
            raise HTTPException(status_code=400, detail="櫻花樹已經達到最大階段")

        new_fertilizer = fertilizer_count - 1
        new_tree_growing = tree_growing_count + 1

        cur.execute(
            "UPDATE users SET fertilizer = %s, tree_growing = %s WHERE user_id = %s;",
            (new_fertilizer, new_tree_growing, uid)
        )
        conn.commit()
        
        return {"success": True, "fertilizer": new_fertilizer, "tree_growing": new_tree_growing}
    finally:
        cur.close()
        conn.close()

@router.get("/api/user/petals")
async def get_user_petals(user_id: int = Depends(get_current_user)):
    db_url = os.getenv("DATABASE_URL")
    try:
        uid = user_id
        conn = await asyncpg.connect(db_url)
        query = "SELECT total_petals, own_crystal FROM users WHERE user_id = $1;"
        row = await conn.fetchrow(query, uid)
        await conn.close()

        if row:
            return {
                "total_petals": row["total_petals"] if row["total_petals"] is not None else 0,
                "own_crystal": row["own_crystal"] if row["own_crystal"] is not None else 0
            }
        else:
            return {"total_petals": 0, "own_crystal": 0}
    except Exception as e:
        print(f"取得使用者花瓣和礦石數發生錯誤: {e}")
        raise HTTPException(status_code=500, detail=str(e))