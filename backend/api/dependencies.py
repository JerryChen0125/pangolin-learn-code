import hashlib
from typing import Optional

from fastapi import Cookie, HTTPException

import core.database as db


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


async def get_session_identity(session_id: Optional[str]):
    if not session_id:
        return None

    session_hash = hash_session_token(session_id)
    pool = await db.get_async_db_connection()

    async with pool.acquire() as conn:
        session = await conn.fetchrow(
            """
            SELECT
                s.user_id,
                u.usertype
            FROM user_sessions s
            JOIN users u ON u.user_id = s.user_id
            WHERE s.session_hash = $1
              AND s.expires_at > NOW()
            """,
            session_hash
        )

    if not session:
        return None

    return {
        "user_id": int(session["user_id"]),
        "usertype": session["usertype"]
    }


async def get_current_user(
    session_cookie: Optional[str] = Cookie(
        None,
        alias="session_id"
    )
) -> int:
    identity = await get_session_identity(session_cookie)

    if not identity:
        raise HTTPException(
            status_code=401,
            detail="未登入或登入已過期，請重新登入"
        )

    return identity["user_id"]