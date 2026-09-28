# judge_worker/main.py
from fastapi import FastAPI
from pydantic import BaseModel
import judge_core # 引入你剛搬過來的核心邏輯

app = FastAPI()

class CodeRequest(BaseModel):
    code: str
    custom_input: str = ""
    testcases: list = []

@app.post("/run-judge")
def run_judge(req: CodeRequest):
    # 呼叫你寫好的判題邏輯
    return judge_core.run_c_code_with_testcases(req.code, req.testcases)

@app.post("/run-trace")
def run_trace(req: CodeRequest):
    # 從 testcases 陣列中提取 input_data
    input_data = req.testcases[0].get("input_data", "") if req.testcases else ""
    return judge_core.generate_execution_trace(req.code, input_data)

# 自訂終端機路由
@app.post("/run-custom")
def run_custom(req: CodeRequest):
    if len(req.code) > 30000 or len(req.custom_input) > 8192:
        return {
            "status": "error",
            "output": "程式碼或輸入資料過長。"
        }

    return judge_core.run_custom_code(req.code, req.custom_input)

# 即時語法檢查路由
@app.post("/lint")
def run_lint(req: CodeRequest):
    return judge_core.lint_c_code(req.code)

# 專給 AI Reflexion Loop 用的純執行路由
@app.post("/run-code")
def run_code(req: CodeRequest):
    # 呼叫 judge_core 裡面的 run_c_code 函數
    return judge_core.run_c_code(req.code)