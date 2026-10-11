# backend/main.py
import asyncio
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from dotenv import load_dotenv

from api.dependencies import get_session_identity

#  引入資料庫連線池管理
from core.database import init_async_pool, close_async_pool
# 引入 RAG 初始化
from rag import init_knowledge_base
#  引入主動式助教服務與 WebSocket 路由
from api.proactive_tutor import proactive_monitoring_task
from api import websockets

#  引入我們拆分的所有 API 路由
from api import routes_tools
from api import routes_ai
from api import routes_levels
from api import routes_shop
from api import routes_user
from api import routes_analysis
from api import routes_pretest
from api import routes_admin
from api import routes_backup

load_dotenv()

app = FastAPI(title="Pangolin Learn Code API")

# 伺服器啟動時，自動初始化向量知識庫
@app.on_event("startup")
async def startup_event():
    #  優先初始化資料庫連線池
    await init_async_pool()
    # 不要用 await 等它！用 create_task 把它踢到背景執行
    asyncio.create_task(init_knowledge_base())
    #  在伺服器啟動時，也一併啟動背景監控任務
    asyncio.create_task(proactive_monitoring_task())
    asyncio.create_task(routes_backup.auto_backup_task()) #啟動自動備份

# 伺服器關閉時安全釋放連線池
@app.on_event("shutdown")
async def shutdown_event():
    await close_async_pool()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:9000",
        "http://127.0.0.1:9000",
        "http://localhost:5500",
        "http://127.0.0.1:5500"
    ],
    allow_credentials=True, 
    allow_methods=["*"],
    # 建議明確列出常用 Header，有助於某些瀏覽器的穩定性
    allow_headers=["Content-Type", "Set-Cookie", "Authorization", "Accept"],
    # 允許前端讀取 Set-Cookie 標頭
    expose_headers=["Set-Cookie"],
)

# ==========================================
#  全域防護：擋住沒登入卻想看 HTML 的人
# ==========================================
@app.middleware("http")
async def check_login_middleware(request: Request, call_next):
    path = request.url.path

    if not path.endswith(".html"):
        return await call_next(request)

    session_token = request.cookies.get("session_id")
    identity = await get_session_identity(session_token)

    user_id = identity["user_id"] if identity else None
    usertype = identity["usertype"] if identity else None

    if path.endswith(".html"):
        public_pages = [
            "/login.html",
            "/register.html",
            "/index.html",
            "/leaderboard.html",
            "/forgetpw.html",
            "/resetpw.html"
        ]

        # 需要登入才能進入的頁面
        if not any(path.endswith(page) for page in public_pages):
            if not user_id:
                return RedirectResponse(url="/login.html")

            # 管理員頁面必須真的從 Session + DB 判斷為 admin
            if (
                path.endswith("/admindashboard.html")
                and usertype != "admin"
            ):
                return RedirectResponse(url="/levels.html")

        else:
            # 已登入後，不允許重新進 login / register
            # index 仍然可以正常返回
            guest_only_pages = [
                "/login.html",
                "/register.html"
            ]

            if (
                user_id
                and any(
                    path.endswith(page)
                    for page in guest_only_pages
                )
            ):
                target_url = (
                    "/admindashboard.html"
                    if usertype == "admin"
                    else "/levels.html"
                )

                return RedirectResponse(url=target_url)

    return await call_next(request)

#  像拼拼圖一樣，把所有 API 路由掛載上去
app.include_router(routes_tools.router)
app.include_router(routes_ai.router)
app.include_router(routes_levels.router)
app.include_router(routes_shop.router)
app.include_router(routes_user.router)
app.include_router(websockets.router)
app.include_router(routes_analysis.router)
app.include_router(routes_pretest.router)
app.include_router(routes_admin.router)
app.include_router(routes_backup.router)
