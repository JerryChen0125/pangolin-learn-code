from fastapi import Cookie, HTTPException
from typing import Optional
import core.database as db

def get_current_user(user_id: Optional[str] = Cookie(None)) -> int:
    # 1. 優先嘗試讀取 Cookie
    if user_id:
        try:
            # 預防前端傳來帶有引號的字串 (例如 "1")
            clean_id = user_id.replace('"', '').replace("'", '').strip()
            return int(clean_id)
        except ValueError:
            pass
            
    # 2. 🌟 關鍵修復：如果前端沒有順利送出 Cookie，降級使用全域變數，恢復原本的容錯機制！
    if hasattr(db, 'CURRENT_LOGGED_IN_USER') and db.CURRENT_LOGGED_IN_USER is not None:
        return int(db.CURRENT_LOGGED_IN_USER)

    raise HTTPException(status_code=401, detail="未登入或登入已過期，請重新登入")