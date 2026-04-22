# backend/main.py
import asyncio
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from dotenv import load_dotenv

# 引入 RAG 初始化
from rag import init_knowledge_base
# 🌟 引入主動式助教服務與 WebSocket 路由
from api.proactive_tutor import proactive_monitoring_task
from api import websockets

# 🌟 引入我們拆分的所有 API 路由
from api import routes_tools
from api import routes_ai
from api import routes_levels
from api import routes_shop
from api import routes_user
from api import routes_analysis

load_dotenv()

app = FastAPI(title="Pangolin Learn Code API")

# 伺服器啟動時，自動初始化向量知識庫
@app.on_event("startup")
async def startup_event():
    await init_knowledge_base()
    # 🌟 在伺服器啟動時，也一併啟動背景監控任務
    asyncio.create_task(proactive_monitoring_task())

app.add_middleware(
    CORSMiddleware,
    # 🌟 關鍵修復：把 ["*"] 換成明確的前端網址清單
    allow_origins=[
        "http://localhost:9000",
        "http://127.0.0.1:9000",
        "http://localhost:5500",  # 預留 VS Code Live Server 預設的 port
        "http://127.0.0.1:5500"
    ],
    allow_credentials=True,  # 這個必須是 True (你原本應該就是 True 了)
    allow_methods=["*"],
    allow_headers=["*"],
)

# ==========================================
# 🌟 全域防護：擋住沒登入卻想看 HTML 的人
# ==========================================
@app.middleware("http")
async def check_login_middleware(request: Request, call_next):
    path = request.url.path

    # 只攔截 .html 結尾的靜態網頁，不影響 API 運作
    if path.endswith(".html"):
        # 🌟 後端機制：設定「免登入白名單」，未在白名單內的 HTML 皆強制跳轉登入頁
        allowed_pages = ["/login.html", "/register.html", "/index.html", "/forgetpw.html", "/resetpw.html"]
        user_id = request.cookies.get("user_id")
        
        if not any(path.endswith(page) for page in allowed_pages):
            if not user_id:
                return RedirectResponse(url="/login.html")
        else:
            # 🌟 新增：如果已經登入，卻試圖訪問首頁或登入註冊頁面，強制導向關卡頁
            guest_only_pages = ["/login.html", "/register.html", "/index.html"]
            if user_id and any(path.endswith(page) for page in guest_only_pages):
                return RedirectResponse(url="/levels.html")

    return await call_next(request)

# 🌟 像拼拼圖一樣，把所有 API 路由掛載上去
app.include_router(routes_tools.router)
app.include_router(routes_ai.router)
app.include_router(routes_levels.router)
app.include_router(routes_shop.router)
app.include_router(routes_user.router)
app.include_router(websockets.router) # 👈 掛載 WebSocket 路由
app.include_router(routes_analysis.router)
