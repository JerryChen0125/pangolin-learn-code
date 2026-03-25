# backend/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

# 引入 RAG 初始化
from rag import init_knowledge_base

# 🌟 引入我們拆分的所有 API 路由
from api import routes_tools
from api import routes_ai
from api import routes_levels
from api import routes_shop
from api import routes_user

load_dotenv()

app = FastAPI(title="Pangolin Learn Code API")

# 伺服器啟動時，自動初始化向量知識庫
@app.on_event("startup")
async def startup_event():
    await init_knowledge_base()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 🌟 像拼拼圖一樣，把所有 API 路由掛載上去
app.include_router(routes_tools.router)
app.include_router(routes_ai.router)
app.include_router(routes_levels.router)
app.include_router(routes_shop.router)
app.include_router(routes_user.router)

# 到這裡就結束了！是不是超級乾淨！🎉