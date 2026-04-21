# backend/routes_tools.py
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from models.schemas import LintRequest, RunRequest
from judge import run_custom_code, lint_c_code, generate_execution_trace
from api.dependencies import get_current_user

router = APIRouter()

# 新增接收前端 Trace 請求的模型
class TraceRequest(BaseModel):
    code: str
    input_data: str = "world\n10 20\n5\n" # 給 scanf 用的預設測資

@router.post("/api/trace")
async def trace_code_endpoint(req: TraceRequest, user_id: int = Depends(get_current_user)):
    return generate_execution_trace(req.code, req.input_data)

@router.post("/api/lint")
async def lint_code_endpoint(req: LintRequest, user_id: int = Depends(get_current_user)):
    return lint_c_code(req.code)

@router.post("/api/run")
async def run_code_endpoint(req: RunRequest, user_id: int = Depends(get_current_user)):
    return run_custom_code(req.code, req.custom_input)