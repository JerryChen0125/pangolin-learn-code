# backend/judge.py
import subprocess
import tempfile
import os

def run_custom_code(code: str, custom_input: str = ""):
    """單純編譯並執行程式碼，給 Terminal 測試用"""
    with tempfile.TemporaryDirectory() as temp_dir:
        source_path = os.path.join(temp_dir, "main.c")
        exec_path = os.path.join(temp_dir, "main")

        with open(source_path, "w", encoding="utf-8") as f:
            f.write(code)

        # 1. 編譯程式碼
        compile_process = subprocess.run(["gcc", source_path, "-o", exec_path], capture_output=True, text=True)
        if compile_process.returncode != 0:
            return {"status": "error", "output": f"編譯錯誤:\n{compile_process.stderr}"}

        # 2. 執行並塞入使用者的自訂輸入
        try:
            run_process = subprocess.run([exec_path], input=custom_input, capture_output=True, text=True, timeout=3)
            if run_process.returncode != 0:
                return {"status": "error", "output": f"執行錯誤:\n{run_process.stderr}"}
            return {"status": "success", "output": run_process.stdout}
        except subprocess.TimeoutExpired:
            return {"status": "error", "output": "Time Limit Exceeded (執行超時超過 3 秒)"}

def run_c_code_with_testcases(code: str, testcases: list):
    """跟資料庫的測資對答案，給 Judge 用"""
    with tempfile.TemporaryDirectory() as temp_dir:
        source_path = os.path.join(temp_dir, "main.c")
        exec_path = os.path.join(temp_dir, "main")

        with open(source_path, "w", encoding="utf-8") as f:
            f.write(code)

        compile_process = subprocess.run(["gcc", source_path, "-o", exec_path], capture_output=True, text=True)
        if compile_process.returncode != 0:
            return {"status": "error", "user_output": "⚠️ 編譯失敗，請檢查一下語法喔！", "raw_error": compile_process.stderr, "time": "0s"}

        # 跑所有隱藏測資
        for idx, tc in enumerate(testcases):
            inp = tc['input_data']
            exp_out = tc['output_data'].strip()
            try:
                run_process = subprocess.run([exec_path], input=inp, capture_output=True, text=True, timeout=3)
                actual_out = run_process.stdout.strip()
                if actual_out != exp_out:
                    return {
                        "status": "error", 
                        "user_output": f"❌ 答案錯誤 (在第 {idx+1} 筆測資失敗)", 
                        "raw_error": f"輸入: {inp}\n預期輸出: {exp_out}\n實際輸出: {actual_out}", 
                        "time": "0.1s"
                    }
            except subprocess.TimeoutExpired:
                return {"status": "error", "user_output": "❌ 執行超時", "raw_error": "Time Limit Exceeded", "time": ">3s"}

        return {"status": "success", "user_output": "✅ 恭喜通關！所有測資皆比對正確！", "raw_error": "", "time": "0.1s"}