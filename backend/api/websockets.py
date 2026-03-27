# backend/api/websockets.py
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import Dict

class ConnectionManager:
    def __init__(self):
        # 核心資料結構：用 user_id 當 key，WebSocket 物件當 value
        self.active_connections: Dict[str, WebSocket] = {}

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

manager = ConnectionManager()

router = APIRouter(tags=["WebSockets"])

# 🌟 絕對路徑：直接在這裡把 /ws/ 寫死！
@router.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    await manager.connect(websocket, user_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(user_id)