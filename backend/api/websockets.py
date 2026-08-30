# backend/api/websockets.py
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict, List

class ConnectionManager:
    def __init__(self):
        # 核心資料結構：用 user_id 當 key，WebSocket 物件當 value
        self.active_connections: Dict[str, WebSocket] = {}
        # 專門管理 admin 的連線池
        self.admin_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.active_connections[user_id] = websocket
        print(f"🔗 WebSocket 連線成功，使用者：{user_id}")

    def disconnect(self, user_id: str):
        if user_id in self.active_connections:
            del self.active_connections[user_id]
            print(f"🔌 WebSocket 連線中斷，使用者：{user_id}")

    async def send_personal_json(self, user_id: str, data: dict):
        if user_id in self.active_connections:
            websocket = self.active_connections[user_id]
            await websocket.send_json(data)

    # ==========================================
    # 管理員專屬的廣播與連線管理
    # ==========================================
    async def connect_admin(self, websocket: WebSocket):
        await websocket.accept()
        self.admin_connections.append(websocket)
        print("🔗 WebSocket 管理員通道連線成功")

    def disconnect_admin(self, websocket: WebSocket):
        if websocket in self.admin_connections:
            self.admin_connections.remove(websocket)
            print("🔌 WebSocket 管理員通道連線中斷")

    async def broadcast_admin(self, data: dict):
        for connection in self.admin_connections:
            try:
                await connection.send_json(data)
            except:
                pass

manager = ConnectionManager()
router = APIRouter(tags=["WebSockets"])

#  絕對安全：管理員專屬通道，不把 ID 暴露在網址上
@router.websocket("/ws/admin")
async def admin_websocket_endpoint(websocket: WebSocket):
    # 強制檢查 Cookie 確保絕對安全
    usertype = websocket.cookies.get("usertype")
    if usertype != "admin":
        await websocket.close(code=1008, reason="Unauthorized")
        return

    await manager.connect_admin(websocket)
    try:
        # 連線成功後，主動推送「初始完整資料」
        from api.routes_admin import get_full_dashboard_data
        full_data = await get_full_dashboard_data()
        await websocket.send_json({"type": "init", "payload": full_data})

        while True:
            # 保持連線，等待前端中斷
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_admin(websocket)

# 保留原本給學生 Proactive Tutor 用的通道
@router.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    await manager.connect(websocket, user_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(user_id)