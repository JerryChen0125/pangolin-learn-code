from typing import Dict, List

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from api.dependencies import get_session_identity


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.admin_connections: List[WebSocket] = []

    async def connect(
        self,
        websocket: WebSocket,
        user_id: str
    ):
        await websocket.accept()

        self.active_connections[user_id] = websocket

        print(
            f"WebSocket 連線成功，使用者：{user_id}"
        )

    def disconnect(
        self,
        user_id: str,
        websocket: WebSocket
    ):
        current = self.active_connections.get(user_id)

        # 防止舊連線關閉時把新的連線一起刪掉
        if current is websocket:
            del self.active_connections[user_id]

            print(
                f"WebSocket 連線中斷，使用者：{user_id}"
            )

    async def send_personal_json(
        self,
        user_id: str,
        data: dict
    ):
        websocket = self.active_connections.get(user_id)

        if websocket:
            await websocket.send_json(data)

    async def connect_admin(
        self,
        websocket: WebSocket
    ):
        await websocket.accept()

        self.admin_connections.append(websocket)

        print("WebSocket 管理員通道連線成功")

    def disconnect_admin(
        self,
        websocket: WebSocket
    ):
        if websocket in self.admin_connections:
            self.admin_connections.remove(websocket)

            print("WebSocket 管理員通道連線中斷")

    async def broadcast_admin(
        self,
        data: dict
    ):
        dead_connections = []

        for connection in self.admin_connections:
            try:
                await connection.send_json(data)
            except Exception:
                dead_connections.append(connection)

        for connection in dead_connections:
            self.disconnect_admin(connection)


manager = ConnectionManager()
router = APIRouter(tags=["WebSockets"])


# ==========================================
# 管理員 WebSocket
# ==========================================
@router.websocket("/ws/admin")
async def admin_websocket_endpoint(
    websocket: WebSocket
):
    session_token = websocket.cookies.get("session_id")
    identity = await get_session_identity(session_token)

    if (
        not identity
        or identity["usertype"] != "admin"
    ):
        await websocket.close(
            code=1008,
            reason="Unauthorized"
        )
        return

    await manager.connect_admin(websocket)

    try:
        from api.routes_admin import get_full_dashboard_data

        full_data = await get_full_dashboard_data()

        await websocket.send_json({
            "type": "init",
            "payload": full_data
        })

        while True:
            await websocket.receive_text()

    except WebSocketDisconnect:
        manager.disconnect_admin(websocket)

    except Exception:
        manager.disconnect_admin(websocket)


# ==========================================
# 一般玩家 WebSocket
# ==========================================
@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket
):
    session_token = websocket.cookies.get("session_id")
    identity = await get_session_identity(session_token)

    if not identity:
        await websocket.close(
            code=1008,
            reason="Unauthorized"
        )
        return

    user_id = str(identity["user_id"])

    await manager.connect(
        websocket,
        user_id
    )

    try:
        while True:
            await websocket.receive_text()

    except WebSocketDisconnect:
        manager.disconnect(
            user_id,
            websocket
        )

    except Exception:
        manager.disconnect(
            user_id,
            websocket
        )