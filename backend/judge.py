# backend/judge.py
import subprocess
import tempfile
import os
import time

def run_c_code(code, timeout_seconds=2):
    """
    接收 C 語言程式碼，編譯並執行，回傳結果與耗時。
    加入了 timeout 機制，防止「無窮迴圈」吃光伺服器資源。
    """
    # 建立一個自動清理的暫存資料夾
    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, 'main.c')
        exec_file = os.path.join(temp_dir, 'main.out')

        # 1. 將程式碼寫入實體檔案 main.c
        with open(source_file, 'w', encoding='utf-8') as f:
            f.write(code)

        # 2. 呼叫 GCC 進行編譯
        # 指令等同於：gcc main.c -o main.out
        compile_process = subprocess.run(
            ['gcc', source_file, '-o', exec_file],
            capture_output=True, text=True
        )

        # 檢查編譯是否失敗 (returncode 不為 0 代表有錯)
        if compile_process.returncode != 0:
            return {
                "status": "error",
                "output": f"【編譯錯誤】\n{compile_process.stderr}",
                "time": "0.00s"
            }

        # 3. 執行編譯出來的二進制檔案
        start_time = time.time()
        try:
            # 加上 timeout 限制，防止死迴圈
            run_process = subprocess.run(
                [exec_file],
                capture_output=True, text=True, timeout=timeout_seconds
            )
            end_time = time.time()
            execution_time = f"{end_time - start_time:.3f}s"

            # 檢查執行期間是否發生錯誤 (例如 Segmentation fault)
            if run_process.returncode != 0:
                return {
                    "status": "error",
                    "output": f"【執行時期錯誤 (Runtime Error)】\n{run_process.stderr}",
                    "time": execution_time
                }

            # 完美成功，回傳標準輸出 (stdout)
            return {
                "status": "success",
                "output": run_process.stdout,
                "time": execution_time
            }

        except subprocess.TimeoutExpired:
            return {
                "status": "error",
                "output": "【執行逾時 (Time Limit Exceeded)】\n程式執行超過限制時間，請檢查是否有無窮迴圈！",
                "time": f">{timeout_seconds}s"
            }