from fastapi import APIRouter
from models.schemas import LintRequest, RunRequest
from judge import run_custom_code, lint_c_code

router = APIRouter()

@router.post("/api/lint")
async def lint_code_endpoint(req: LintRequest):
    return lint_c_code(req.code)

@router.post("/api/run")
async def run_code_endpoint(req: RunRequest):
    return run_custom_code(req.code, req.custom_input)