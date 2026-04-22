from fastapi import Cookie, HTTPException
from typing import Optional
import core.database as db

def get_current_user(user_id: Optional[str] = Cookie(None)) -> int:
    # 1. 嘗試讀取 Cookie
    if user_id:
        try:
            clean_id = user_id.replace('"', '').replace("'", "").strip()
            return int(clean_id)
        except ValueError:
            pass
            
    # 🌟 修正：徹底刪除原本的 "if hasattr(db, 'CURRENT_LOGGED_IN_USER')..." 區塊
    # 不再提供任何預設值
    
    raise HTTPException(status_code=401, detail="未登入或登入已過期，請重新登入")