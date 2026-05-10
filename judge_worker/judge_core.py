# backend/judge.py
import subprocess
import tempfile
import os
import time
import re
import json
import resource  # 🌟 引入 Linux 系統資源限制套件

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
            run_process = subprocess.run([exec_path], input=custom_input, capture_output=True, text=True, timeout=3, preexec_fn=set_process_limits)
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
                run_process = subprocess.run([exec_path], input=inp, capture_output=True, text=True, timeout=3, preexec_fn=set_process_limits)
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


def run_c_code(code, timeout_seconds=2):
    """接收 C 語言程式碼，編譯並執行，不檢查測資。"""
    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, 'main.c')
        exec_file = os.path.join(temp_dir, 'main.out')

        with open(source_file, 'w', encoding='utf-8') as f:
            f.write(code)

        compile_process = subprocess.run(
            ['gcc', source_file, '-o', exec_file],
            capture_output=True, text=True
        )

        if compile_process.returncode != 0:
            return {"status": "error", "output": f"【編譯錯誤】\n{compile_process.stderr}", "time": "0.00s"}

        start_time = time.time()
        try:
            run_process = subprocess.run(
                [exec_file], capture_output=True, text=True, timeout=timeout_seconds, preexec_fn=set_process_limits
            )
            execution_time = f"{time.time() - start_time:.3f}s"

            if run_process.returncode != 0:
                return {"status": "error", "output": f"【執行時期錯誤】\n{run_process.stderr}", "time": execution_time}

            return {"status": "success", "output": run_process.stdout, "time": execution_time}

        except subprocess.TimeoutExpired:
            return {"status": "error", "output": "【執行逾時 (TLE)】", "time": f">{timeout_seconds}s"}


def run_c_code_with_testcases(code, testcases, timeout_seconds=2):
    """
    編譯一次後，迴圈跑完所有資料庫測資。
    會將 input_data 餵給 stdin，並將 stdout 與 output_data 進行比對。
    """
    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, 'main.c')
        exec_file = os.path.join(temp_dir, 'main.out')

        # 1. 寫入程式碼並編譯 (只需要編譯一次)
        with open(source_file, 'w', encoding='utf-8') as f:
            f.write(code)

        compile_process = subprocess.run(
            ['gcc', source_file, '-o', exec_file],
            capture_output=True, text=True
        )

        if compile_process.returncode != 0:
            return {
                "status": "error",
                "output": f"【編譯錯誤 (Compile Error)】\n{compile_process.stderr}",
                "time": "0.00s"
            }

        # 2. 逐一執行測試資料
        total_time = 0.0
        total_cases = len(testcases)

        for i, tc in enumerate(testcases):
            input_data = tc.get('input_data', '')
            expected_output = tc.get('output_data', '')

            start_time = time.time()
            try:
                # 執行程式，並透過 input 參數把測資餵給 C 語言的 scanf
                run_process = subprocess.run(
                    [exec_file],
                    input=input_data,       # 🌟 將測資當作鍵盤輸入
                    capture_output=True,
                    text=True,
                    timeout=timeout_seconds,
                    preexec_fn=set_process_limits
                )
                
                # 累加耗時
                total_time += (time.time() - start_time)

                # 檢查執行時期錯誤 (例如存取違規 Segmentation fault)
                if run_process.returncode != 0:
                    return {
                        "status": "error",
                        "output": f"【執行時期錯誤 (Runtime Error) - 測資 {i+1}】\n{run_process.stderr}",
                        "time": f"{total_time:.3f}s"
                    }

                # 🌟 最關鍵的步驟：比對答案 (AC / WA)。  修正：改為逐行使用 rstrip() 清除「右側」多餘空白，完美保留左側的排版空白！
                actual_output = "\n".join(line.rstrip() for line in run_process.stdout.splitlines()).rstrip()
                expected_clean = "\n".join(line.rstrip() for line in expected_output.splitlines()).rstrip()

                if actual_output != expected_clean:
                    return {
                        "status": "error",
                        "output": f"【答案錯誤 (Wrong Answer) - 測資 {i+1}】\n\n[你的輸入]\n{input_data}\n\n[預期輸出]\n{expected_clean}\n\n[你的輸出]\n{actual_output}",
                        "time": f"{total_time:.3f}s"
                    }

            except subprocess.TimeoutExpired:
                return {
                    "status": "error",
                    "output": f"【執行逾時 (Time Limit Exceeded) - 測資 {i+1}】\n程式陷入死迴圈，執行超過限制時間！",
                    "time": f">{timeout_seconds}s"
                }

        # 3. 全部測資都通過了！
        return {
            "status": "success",
            "output": f"【All Passed! (AC)】\n太棒了！你完美通過了全部 {total_cases} 筆測試資料！\n恭喜獲得 10 片櫻花花瓣 🌸",
            "time": f"{total_time:.3f}s"
        }
    def parse_gcc_errors(raw_error):
        """解析 GCC 報錯字串，提取行號與錯誤訊息"""
        errors = []
        # 正則表達式匹配 main.c:5:10: error: ...
        pattern = r"main\.c:(\d+):(\d+): (error|warning): (.*)"
        matches = re.finditer(pattern, raw_error)
    
        for match in matches:
            errors.append({
                "row": int(match.group(1)) - 1, # Ace Editor 行號從 0 開始
                "column": int(match.group(2)),
                "type": match.group(3),        # 'error' 或 'warning'
                "text": match.group(4).strip() # 錯誤文字
            })
        return errors
    
def lint_c_code(code: str):
    """
    即時語法檢查專用：使用 -fsyntax-only
    """
    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, 'main.c')

        with open(source_file, 'w', encoding='utf-8') as f:
            f.write(code)

        # 執行 gcc 但加上 -fsyntax-only
        compile_process = subprocess.run(
            ['gcc', '-fsyntax-only', source_file],
            capture_output=True, text=True
        )

        if compile_process.returncode != 0:
            return {"status": "error", "error_message": compile_process.stderr}
        
        return {"status": "success", "error_message": ""}
    

def generate_execution_trace(code: str, input_data: str = "world\n10 20\n5\n"):
    """編譯並利用 GDB 產生程式碼的執行追蹤數據"""

    # 🌟 終端機魔法：強制關閉 C 語言的 stdout 緩衝區
    # 這樣就算只印出一個 '*' (沒有換行)，也會立刻寫入 stdout.txt 給 GDB 抓取！
    # 修正：移除多餘的 \n，將 setvbuf 直接接在 { 後面同行，確保行號絕對不偏移！
    code = re.sub(
        r'(int\s+main\s*\([^)]*\)\s*\{)', 
        r'\1 setvbuf(stdout, NULL, _IONBF, 0);', 
        code, 
        count=1
    )

    with tempfile.TemporaryDirectory() as temp_dir:
        source_path = os.path.join(temp_dir, "main.c")
        exec_path = os.path.join(temp_dir, "main")
        trace_output_path = os.path.join(temp_dir, "trace_output.json")
        input_path = os.path.join(temp_dir, "input.txt")

        with open(source_path, "w", encoding="utf-8") as f:
            f.write(code)

        # 寫入預設測資給 scanf 使用
        with open(input_path, "w", encoding="utf-8") as f:
            f.write(input_data)

        compile_process = subprocess.run(
            ["gcc", "-g", source_path, "-o", exec_path], 
            capture_output=True, text=True
        )
        if compile_process.returncode != 0:
            return {"status": "error", "message": "編譯錯誤", "details": compile_process.stderr}

        try:
            subprocess.run(
                ["gdb", "-batch", "-q", "-x", "/app/gdb_tracer.py", exec_path],
                cwd=temp_dir,
                timeout=5
            )
            
            if os.path.exists(trace_output_path):
                with open(trace_output_path, "r", encoding="utf-8") as f:
                    trace_data = json.load(f)
                return {
                    "status": "success", 
                    "code": code,
                    "trace": trace_data["trace"]
                }
            else:
                return {"status": "error", "message": "追蹤數據產生失敗 (未找到紀錄檔)"}

        except subprocess.TimeoutExpired:
            return {"status": "error", "message": "執行超時（可能有死迴圈）"}
        except Exception as e:
            return {"status": "error", "message": str(e)}
        
def set_process_limits():
    """
    這是在 C 語言程式 (a.out) 執行前的最後一毫秒，
    由 Linux 系統強制套上的四層限制(主要為了限制每次提交的資源消耗)。
    """
    # 1. 記憶體限制 (例如 64MB) - 防 while(1) malloc
    MAX_MEM = 64 * 1024 * 1024 
    resource.setrlimit(resource.RLIMIT_AS, (MAX_MEM, MAX_MEM))
    
    # 2. 檔案寫入限制 (例如 1MB) - 防 while(1) fprintf
    MAX_FILE = 1 * 1024 * 1024 
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_FILE, MAX_FILE))
    
    # 3. CPU 時間限制 (例如 3 秒) - 防死迴圈吃光 CPU 運算力
    # 這比 Python 的 timeout 更底層，時間到系統直接發送 SIGKILL
    MAX_CPU = 3 
    resource.setrlimit(resource.RLIMIT_CPU, (MAX_CPU, MAX_CPU))
    
    # 4. 程序數量限制 (例如 0) - 防禦最可怕的 Fork Bomb 攻擊
    # 禁止 C 語言程式呼叫 fork() 或 system() 產生新程序或執行系統指令
    resource.setrlimit(resource.RLIMIT_NPROC, (0, 0))