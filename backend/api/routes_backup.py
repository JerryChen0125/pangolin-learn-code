# backend/api/routes_backup.py
import os
import json
import asyncio
import subprocess
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from api.routes_admin import get_current_admin

router = APIRouter(tags=["Backup"])

BACKUP_DIR = "/app/backup"
CONFIG_FILE = os.path.join(BACKUP_DIR, "config.json")
DB_URL = os.getenv("DATABASE_URL")
BACKUP_PW = os.getenv("BACKUP_PASSWORD")

# 確保備份資料夾存在
os.makedirs(BACKUP_DIR, exist_ok=True)

class BackupRequest(BaseModel):
    password: str

class RestoreRequest(BaseModel):
    password: str
    filename: str

class ConfigRequest(BaseModel):
    password: str
    auto_enabled: bool
    backup_time: str  # 格式如 "03:00"
class VerifyRequest(BaseModel):
    password: str

def get_config():
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, "r") as f:
            return json.load(f)
    return {"auto_enabled": False, "backup_time": "03:00"}

def save_config(config):
    with open(CONFIG_FILE, "w") as f:
        json.dump(config, f)

def execute_backup(filename_prefix="backup_manual"):
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filepath = os.path.join(BACKUP_DIR, f"{filename_prefix}_{timestamp}.sql")
    
    # 執行 pg_dump，加上 -c (clean) 確保還原時會先 drop 再 create
    cmd = ["pg_dump", "-d", DB_URL, "-c", "-f", filepath]
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    if result.returncode != 0:
        raise Exception(f"Backup failed: {result.stderr}")
    return filepath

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
    
    filepath = os.path.join(BACKUP_DIR, req.filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="找不到指定的備份檔")
    
    try:
        # 執行 psql 進行還原
        cmd = ["psql", "-d", DB_URL, "-f", filepath]
        result = subprocess.run(cmd, capture_output=True, text=True)
        if result.returncode != 0:
            raise Exception(f"Restore failed: {result.stderr}")
        return {"success": True, "message": "資料庫還原成功！"}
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
                    last_backup_date = current_date
        except Exception as e:
            print(f"自動備份發生錯誤: {e}")
        
        await asyncio.sleep(30) # 每分鐘檢查一次

@router.post("/api/admin/backups/verify")
async def verify_backup_password(req: VerifyRequest, admin_id: int = Depends(get_current_admin)):
    if req.password != BACKUP_PW:
        raise HTTPException(status_code=403, detail="備份密碼錯誤")
    return {"success": True, "message": "驗證成功"}