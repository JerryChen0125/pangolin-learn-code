# backend/judge.py
import subprocess
import tempfile
import os
import time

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
                [exec_file], capture_output=True, text=True, timeout=timeout_seconds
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
                    timeout=timeout_seconds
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

                # 🌟 最關鍵的步驟：比對答案 (AC / WA)
                # 使用 strip() 忽略字串前後多餘的空白和換行，避免學生因為多印一個空格就失敗
                actual_output = run_process.stdout.strip()
                expected_clean = expected_output.strip()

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
