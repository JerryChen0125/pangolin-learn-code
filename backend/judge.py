# backend/judge.py
import requests
import os

JUDGE_URL = os.getenv("JUDGE_URL", "http://judge_worker:5001")

def run_c_code_with_testcases(code: str, testcases: list):
    try:
        response = requests.post(f"{JUDGE_URL}/run-judge", json={"code": code, "testcases": testcases}, timeout=10)
        return response.json()
    except Exception as e:
        return {"status": "error", "user_output": "❌ 判題機連線失敗", "raw_error": str(e)}

def generate_execution_trace(code: str, input_data: str = "world\n10 20\n5\n"):
    try:
        response = requests.post(f"{JUDGE_URL}/run-trace", json={"code": code, "testcases": [{"input_data": input_data, "output_data": ""}]}, timeout=10)
        return response.json()
    except Exception as e:
        return {"status": "error", "message": "追蹤伺服器連線失敗", "details": str(e)}

# 自訂終端機的轉發器
def run_custom_code(code: str, custom_input: str = ""):
    try:
        response = requests.post(
            f"{JUDGE_URL}/run-custom", 
            json={"code": code, "custom_input": custom_input}, 
            timeout=5
        )
        return response.json()
    except Exception as e:
        return {"status": "error", "output": f"❌ 判題機連線失敗: {str(e)}"}

# 即時語法檢查 (Lint) 的轉發器
def lint_c_code(code: str):
    try:
        response = requests.post(
            f"{JUDGE_URL}/lint", 
            json={"code": code}, 
            timeout=3
        )
        return response.json()
    except Exception as e:
        return {"status": "error", "error_message": f"❌ 語法檢查連線失敗: {str(e)}"}
    
# 🌟 補回：給 AI Reflexion 代理專用的轉發器
def run_c_code(code: str, timeout_seconds: int = 2):
    try:
        response = requests.post(
            f"{JUDGE_URL}/run-code", 
            json={"code": code}, 
            timeout=timeout_seconds + 3 # 網路請求的 timeout 設得比執行時間長一點
        )
        return response.json()
    except Exception as e:
        return {"status": "error", "output": f"❌ 判題機連線失敗: {str(e)}", "time": "0.00s"}