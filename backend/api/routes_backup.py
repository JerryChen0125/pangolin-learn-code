# backend/api/routes_backup.py
import os
import json
import asyncio
import subprocess
from datetime import datetime
from urllib.parse import urlparse, unquote
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from api.routes_admin import get_current_admin
from core.database import init_async_pool, close_async_pool  #  引入資料庫連線池控制

router = APIRouter(tags=["Backup"])

BACKUP_DIR = "/app/backup"
CONFIG_FILE = os.path.join(BACKUP_DIR, "config.json")
DB_URL = os.getenv("DATABASE_URL")
BACKUP_PW = os.getenv("BACKUP_PASSWORD")

os.makedirs(BACKUP_DIR, exist_ok=True)

class VerifyRequest(BaseModel):
    password: str

class BackupRequest(BaseModel):
    password: str

class RestoreRequest(BaseModel):
    password: str
    filename: str

class DeleteRequest(BaseModel):
    password: str
    filename: str

class ConfigRequest(BaseModel):
    password: str
    auto_enabled: bool
    backup_time: str 

def get_config():
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, "r") as f:
            return json.load(f)
    return {"auto_enabled": False, "backup_time": "03:00"}

def save_config(config):
    with open(CONFIG_FILE, "w") as f:
        json.dump(config, f)

def pg_env():
    """把 DATABASE_URL 拆成 libpq 的環境變數 (PGHOST、PGPASSWORD...) 交給 pg_dump / psql。

    連線資訊 (含密碼) 不再放在指令參數上，避免被 `ps` 等工具看到。
    """
    url = urlparse(DB_URL or "")
    env = os.environ.copy()
    env.update({
        "PGHOST": url.hostname or "localhost",
        "PGPORT": str(url.port or 5432),
        "PGUSER": unquote(url.username or ""),
        "PGPASSWORD": unquote(url.password or ""),
        "PGDATABASE": unquote(url.path.lstrip("/")),
    })
    return env

def execute_backup(filename_prefix="backup_manual"):
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filepath = os.path.join(BACKUP_DIR, f"{filename_prefix}_{timestamp}.sql")
    
    cmd = ["pg_dump", "-c", "-f", filepath]
    result = subprocess.run(cmd, capture_output=True, text=True, env=pg_env())
    
    if result.returncode != 0:
        raise Exception(f"Backup failed: {result.stderr}")
    return filepath

def cleanup_old_backups(keep_count=14):
    """清理過舊的自動備份檔，預設保留最新 14 份"""
    auto_backups = [f for f in os.listdir(BACKUP_DIR) if f.startswith("backup_auto_") and f.endswith(".sql")]
    auto_backups.sort(reverse=True) # 依檔名(時間)遞減排序，最新的在前面
    
    for f in auto_backups[keep_count:]:
        try:
            os.remove(os.path.join(BACKUP_DIR, f))
            print(f"自動清理舊備份檔: {f}")
        except Exception as e:
            print(f"清理舊備份檔失敗: {e}")

@router.post("/api/admin/backups/verify")
async def verify_backup_password(req: VerifyRequest, admin_id: int = Depends(get_current_admin)):
    if req.password != BACKUP_PW:
        raise HTTPException(status_code=403, detail="備份密碼錯誤")
    return {"success": True, "message": "驗證成功"}

@router.get("/api/admin/backups")
async def list_backups(admin_id: int = Depends(get_current_admin)):
    files = []
    for f in os.listdir(BACKUP_DIR):
        if f.endswith(".sql"):
            path = os.path.join(BACKUP_DIR, f)
            stat = os.stat(path)
            files.append({
                "filename": f,
                "size_mb": round(stat.st_size / (1024 * 1024), 2),
                "created_at": datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
            })
    files.sort(key=lambda x: x["created_at"], reverse=True)
    return {"success": True, "backups": files, "config": get_config()}

@router.post("/api/admin/backups/create")
async def create_backup(req: BackupRequest, admin_id: int = Depends(get_current_admin)):
    if req.password != BACKUP_PW:
        raise HTTPException(status_code=403, detail="備份密碼錯誤")
    try:
        filepath = execute_backup("backup_manual")
        return {"success": True, "message": "備份成功", "file": os.path.basename(filepath)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/api/admin/backups/restore")
async def restore_backup(req: RestoreRequest, admin_id: int = Depends(get_current_admin)):
    if req.password != BACKUP_PW:
        raise HTTPException(status_code=403, detail="備份密碼錯誤")
    
    #  防護一：使用 os.path.basename 過濾檔名，防止目錄穿越攻擊
    safe_filename = os.path.basename(req.filename)
    filepath = os.path.join(BACKUP_DIR, safe_filename)
    
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="找不到指定的備份檔")
    
    try:
        #  防護二：暫停伺服器的資料庫連線池，避免還原時發生資料表鎖定 (Lock) 錯誤
        print("準備還原資料庫，正在安全斷開連線池...")
        await close_async_pool()
        
        # 執行 psql 進行還原
        cmd = ["psql", "-f", filepath]
        result = subprocess.run(cmd, capture_output=True, text=True, env=pg_env())
        
        #  還原結束，重新啟動連線池
        print("資料庫還原完成，正在重新啟動連線池...")
        await init_async_pool()
        
        if result.returncode != 0:
            raise Exception(f"Restore failed: {result.stderr}")
        return {"success": True, "message": "資料庫還原成功！"}
        
    except Exception as e:
        # 即使發生錯誤，也要確保連線池有重啟，否則伺服器會永久斷線
        await init_async_pool()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/api/admin/backups/delete")
async def delete_backup(req: DeleteRequest, admin_id: int = Depends(get_current_admin)):
    if req.password != BACKUP_PW:
        raise HTTPException(status_code=403, detail="備份密碼錯誤")
    
    #  防護一：使用 os.path.basename 過濾檔名，防止目錄穿越攻擊
    safe_filename = os.path.basename(req.filename)
    filepath = os.path.join(BACKUP_DIR, safe_filename)
    
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="找不到指定的備份檔")
    
    try:
        os.remove(filepath)
        return {"success": True, "message": "備份檔已成功刪除！"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/api/admin/backups/config")
async def update_config(req: ConfigRequest, admin_id: int = Depends(get_current_admin)):
    if req.password != BACKUP_PW:
        raise HTTPException(status_code=403, detail="備份密碼錯誤")
    config = {"auto_enabled": req.auto_enabled, "backup_time": req.backup_time}
    save_config(config)
    return {"success": True, "message": "排程設定已更新"}

# 背景自動備份任務
async def auto_backup_task():
    print("啟動背景自動備份排程監聽...")
    last_backup_date = None
    while True:
        try:
            config = get_config()
            if config.get("auto_enabled"):
                now = datetime.now()
                target_time = config.get("backup_time", "03:00")
                current_time = now.strftime("%H:%M")
                current_date = now.strftime("%Y-%m-%d")
                
                if current_time == target_time and last_backup_date != current_date:
                    print(f"[{current_time}] 觸發系統自動備份...")
                    execute_backup("backup_auto")
                    cleanup_old_backups(14)  #  執行備份後自動清理舊檔案
                    last_backup_date = current_date
        except Exception as e:
            print(f"自動備份發生錯誤: {e}")
        
        await asyncio.sleep(30) # 30 秒檢查一次避免錯過時間