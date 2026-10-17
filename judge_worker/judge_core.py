# backend/judge.py
import subprocess
import tempfile
import os
import time
import re
import json
import resource  #  引入 Linux 系統資源限制套件
import signal
CUSTOM_OUTPUT_LIMIT = 4096
from pycparser import c_parser, c_ast #  新增：引入 AST 解析套件

# ==========================================
# 🛡️ 靜態程式碼安全安檢 (防禦 root 越權)
# ==========================================
class SecurityVisitor(c_ast.NodeVisitor):
    def __init__(self):
        self.forbidden_funcs = {
            "system", "popen", "fork", "clone", "exec", "execvp", 
            "remove", "rename", "socket", "fopen", "freopen", "open"
        }
        self.violation = None

    #  掃描所有的「識別字 (ID)」，防堵函數指標與各種變形
    def visit_ID(self, node):
        if node.name in self.forbidden_funcs:
            self.violation = node.name
        self.generic_visit(node)

def ast_security_check(code_str: str) -> dict:
    """使用 AST 進行深度的語法結構安全掃描"""
    if not code_str:
        return {"status": "safe"}
    
    # 將 Windows 風格的 \r\n 統一替換為 \n，並濾除單獨的 \r
    code_str = code_str.replace('\r\n', '\n').replace('\r', '\n')

    #  1. 暴力清除所有註解 (避免中文註解導致 pycparser 崩潰)
    # 這是為了修補 Lexer 無法處理非 ASCII 字元的缺陷
    clean_code = re.sub(r'//.*', '', code_str)
    clean_code = re.sub(r'/\*.*?\*/', '', clean_code, flags=re.DOTALL)
    
    #  2. 拔除所有的前置處理器指令 (#include, #define 等)
    # 因為 pycparser 在沒有預處理的情況下看不懂巨集與標頭檔
    clean_code = re.sub(r'^\s*#.*', '', clean_code, flags=re.MULTILINE)
    
    # 3. 為了讓 pycparser 認識標準類型，我們給它一點假提示
    fake_typedefs = "typedef int size_t; typedef int bool;\n"
    clean_code = fake_typedefs + clean_code

    parser = c_parser.CParser()
    
    try:
        # 4. 生成抽象語法樹 (AST)
        ast = parser.parse(clean_code)
        
        # 5. 派出巡邏員去爬樹
        visitor = SecurityVisitor()
        visitor.visit(ast)
        
        if visitor.violation:
            msg = f"⚠️ 安全攔截：禁止使用系統層級或危險的函數 -> {visitor.violation}"
            return {"status": "error", "output": msg, "user_output": msg, "raw_error": "Security Violation", "time": "0s"}
            
        return {"status": "safe"}

    except Exception as e:
        #  恢復為「安全放行」模式，將語法錯誤交由 GCC 處理
        # 如果學生寫了完全無法編譯的爛 Code (如誤打中文、少括號)，
        # pycparser 會崩潰。此時我們不該擋下，而是回傳 safe，
        # 讓這份爛 Code 送去給 GCC 編譯，這樣學生才會看到真正的「編譯錯誤」！
        print(f"[背景日誌] AST 遇到無法解析的語法，直接交由 GCC 處理: {str(e)}")
        return {"status": "safe"}

def check_code_security(code: str) -> dict:
    """在編譯前掃描程式碼，攔截危險的標頭檔與系統操作"""
    
    # 1. 擋下危險的標頭檔 (作業系統層級、網路、多執行緒)
    forbidden_headers = [
        r"windows\.h", r"unistd\.h", r"sys/.*", r"pthread\.h", 
        r"arpa/.*", r"netdb\.h", r"conio\.h", r"dirent\.h"
    ]
    for header in forbidden_headers:
        if re.search(fr'#include\s*[<"]{header}[>"]', code):
            # 先在外面把字串處理乾淨，避開 f-string 不能用反斜線的語法限制
            clean_header = header.replace('\\.', '.').replace('.*', '*')
            msg = f"⚠️ 安全攔截：禁止引入與解題無關的標頭檔 ({clean_header})"
            # 回傳多種 key 以相容不同的函式出口
            return {"status": "error", "output": msg, "user_output": msg, "raw_error": "Security Violation", "time": "0s"}

    #  新增防禦：禁止包含本地檔案或絕對路徑 (阻擋編譯器診斷訊息洩漏 LFI 漏洞)
    # 攔截使用雙引號的本地引入 ("...")，以及使用斜線或上一層符號的絕對/相對路徑 (< /... > 或 < ../... >)
    if re.search(r'#include\s*".*?"', code) or re.search(r'#include\s*<\s*[/\\\.].*?>', code):
        msg = "⚠️ 安全攔截：禁止引入本地端檔案或絕對路徑"
        return {"status": "error", "output": msg, "user_output": msg, "raw_error": "Security Violation", "time": "0s"}

    # 2. 擋下危險的系統函數 (開程序、刪除檔案、網路連線、開檔案) - 保留正則作為雙重防護
    forbidden_funcs = [
        "system", "popen", "fork", "clone", "exec", "execvp", 
        "remove", "rename", "socket",
        "fopen", "freopen", "open"  
    ]
    for func in forbidden_funcs:
        # \b 確保是完整單字匹配，\s*\( 確保後面有括號 (代表函數呼叫)
        if re.search(fr'\b{func}\s*\(', code):
            msg = f"⚠️ 安全攔截：禁止使用系統層級或危險的函數 -> {func}()"
            return {"status": "error", "output": msg, "user_output": msg, "raw_error": "Security Violation", "time": "0s"}

    #  3. 啟動 AST 語法層級檢測 (精準捕捉函數指標與變數賦值)
    ast_result = ast_security_check(code)
    if ast_result["status"] != "safe":
        return ast_result

    return {"status": "safe"}

def run_custom_code(code: str, custom_input: str = ""):
    """自由執行：預先傳入 stdin，回傳 stdout、stderr 和結束碼。"""

    MAX_DISPLAY_BYTES = CUSTOM_OUTPUT_LIMIT

    sec_check = check_code_security(code)

    if sec_check["status"] != "safe":
        return {
            "status": "error",
            "stdout": "",
            "stderr": sec_check.get("output", "安全檢查未通過"),
            "exit_code": None
        }

    with tempfile.TemporaryDirectory() as temp_dir:
        source_path = os.path.join(temp_dir, "main.c")
        exec_path = os.path.join(temp_dir, "main")

        with open(source_path, "w", encoding="utf-8") as source:
            source.write(code)

        # 編譯
        try:
            compiled = subprocess.run(
                ["gcc", source_path, "-o", exec_path],
                capture_output=True,
                text=True,
                timeout=10,
                preexec_fn=set_compile_limits
            )
        except subprocess.TimeoutExpired:
            return {
                "status": "timeout",
                "stdout": "",
                "stderr": "編譯超時。",
                "exit_code": None
            }

        if compiled.returncode != 0:
            return {
                "status": "compile_error",
                "stdout": "",
                "stderr": compiled.stderr[:MAX_DISPLAY_BYTES],
                "exit_code": compiled.returncode
            }

        os.chmod(temp_dir, 0o755)
        os.chmod(exec_path, 0o755)

        # 將 stdout、stderr 寫入暫存檔，避免大量輸出塞爆記憶體
        with tempfile.TemporaryFile() as out_file, \
            tempfile.TemporaryFile() as err_file:

            def read_capped(file):
                file.seek(0)
                raw = file.read(MAX_DISPLAY_BYTES + 1)

                truncated = len(raw) > MAX_DISPLAY_BYTES

                text = raw[:MAX_DISPLAY_BYTES].decode(
                    "utf-8",
                    errors="replace"
                )

                if truncated:
                    text += "\n…（輸出過長，已截斷）"

                return text

            try:
                result = subprocess.run(
                    [exec_path],
                    input=custom_input,
                    text=True,
                    stdout=out_file,
                    stderr=err_file,
                    timeout=3,
                    preexec_fn=set_custom_process_limits
                )
            except subprocess.TimeoutExpired:
                stdout = read_capped(out_file)
                stderr = read_capped(err_file)

                timeout_message = "執行超時（超過 3 秒）。"

                if stderr:
                    stderr += f"\n{timeout_message}"
                else:
                    stderr = timeout_message

                return {
                    "status": "timeout",
                    "stdout": stdout,
                    "stderr": stderr,
                    "exit_code": None,
                    "output": stdout if stdout else stderr
                }

            # 超過自由執行輸出上限時，Linux 會以 SIGXFSZ 終止程式
            if result.returncode == -signal.SIGXFSZ:
                return {
                    "status": "output_limit",
                    "stdout": "",
                    "stderr": "",
                    "exit_code": None,
                    "output": (
                        "輸出量過大，程式已停止執行。\n"
                        "請檢查迴圈次數或輸入資料。"
                    )
                }

            stdout = read_capped(out_file)
            stderr = read_capped(err_file)

            return {
                "status": "success" if result.returncode == 0 else "error",
                "stdout": stdout,
                "stderr": stderr,
                "exit_code": result.returncode,
                "output": stdout if result.returncode == 0 else stderr
            }

def run_c_code(code, timeout_seconds=2):
    """接收 C 語言程式碼，編譯並執行，不檢查測資。"""
    sec_check = check_code_security(code)
    if sec_check["status"] != "safe": return sec_check

    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, 'main.c')
        exec_file = os.path.join(temp_dir, 'main.out')

        with open(source_file, 'w', encoding='utf-8') as f:
            f.write(code)

        # 加入編譯超時與記憶體防禦
        try:
            compile_process = subprocess.run(
                ['gcc', source_file, '-o', exec_file],
                capture_output=True, text=True,
                timeout=10, 
                preexec_fn=set_compile_limits
            )
        except subprocess.TimeoutExpired:
            return {"status": "error", "output": "編譯超時：系統判定為惡意編譯攻擊", "time": "0.00s"}

        if compile_process.returncode != 0:
            return {"status": "error", "output": f"【編譯錯誤】\n{compile_process.stderr}", "time": "0.00s"}

        # 幫 nobody 開門
        os.chmod(temp_dir, 0o755)
        os.chmod(exec_file, 0o755)

        start_time = time.time()
        try:
            run_process = subprocess.run(
                [exec_file],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=timeout_seconds,
                preexec_fn=set_process_limits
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
    sec_check = check_code_security(code)
    if sec_check["status"] != "safe":
        return {
            **sec_check,
            "result_type": "security_violation"
        }

    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, 'main.c')
        exec_file = os.path.join(temp_dir, 'main.out')

        # 1. 寫入程式碼並編譯 (只需要編譯一次)
        with open(source_file, 'w', encoding='utf-8') as f:
            f.write(code)

        #  補上 1：加入編譯超時與記憶體防禦
        try:
            compile_process = subprocess.run(
                ['gcc', source_file, '-o', exec_file],
                capture_output=True, text=True,
                timeout=10, 
                preexec_fn=set_compile_limits
            )
        except subprocess.TimeoutExpired:
            return {
                "status": "error",
                "result_type": "compile_timeout",
                "output": "編譯超時：系統判定為惡意編譯攻擊",
                "time": "0.00s"
            }

        if compile_process.returncode != 0:
            return {
                "status": "error",
                "result_type": "compile_error",
                "output": f"【編譯錯誤 (Compile Error)】\n{compile_process.stderr}",
                "time": "0.00s"
            }

        # 幫 nobody 開門！
        os.chmod(temp_dir, 0o755)
        os.chmod(exec_file, 0o755)
        #  逐一執行測試資料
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
                    input=input_data,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=timeout_seconds,
                    preexec_fn=set_process_limits
                )
                
                # 累加耗時
                total_time += (time.time() - start_time)

                # 檢查執行時期錯誤 (例如存取違規 Segmentation fault)
                if run_process.returncode != 0:
                    return {
                            "status": "error",
                            "result_type": "runtime_error",
                            "output": f"【執行時期錯誤 (Runtime Error) - 測資 {i+1}】\n{run_process.stderr}",
                            "failed_case": i + 1,
                            "input_data": input_data,
                            "exit_code": run_process.returncode,
                            "time": f"{total_time:.3f}s"
                        }

                #  最關鍵的步驟：比對答案 (AC / WA)。  修正：改為逐行使用 rstrip() 清除「右側」多餘空白，完美保留左側的排版空白！
                actual_output = "\n".join(line.rstrip() for line in run_process.stdout.splitlines()).rstrip()
                expected_clean = "\n".join(line.rstrip() for line in expected_output.splitlines()).rstrip()

                if actual_output != expected_clean:
                    return {
                        "status": "error",
                        "result_type": "wrong_answer",
                        "output": f"【答案錯誤 (Wrong Answer) - 測資 {i+1}】\n\n[你的輸入]\n{input_data}\n\n[預期輸出]\n{expected_clean}\n\n[你的輸出]\n{actual_output}",
                        "failed_case": i + 1,
                        "input_data": input_data,
                        "expected_output": expected_clean,
                        "actual_output": actual_output,
                        "time": f"{total_time:.3f}s"
                    }

            except subprocess.TimeoutExpired:
                return {
                    "status": "error",
                    "result_type": "time_limit_exceeded",
                    "output": f"【執行逾時 (Time Limit Exceeded) - 測資 {i+1}】\n程式執行超過限制時間。",
                    "failed_case": i + 1,
                    "input_data": input_data,
                    "time": f">{timeout_seconds}s"
                }

        # 3. 全部測資都通過了！
        return {
            "status": "success",
            "result_type": "accepted",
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
    即時語法檢查專用：只做 GCC syntax check，不執行學生程式
    """

    # 與正式判題使用相同安全檢查
    sec_check = check_code_security(code)
    if sec_check["status"] != "safe":
        return {
            "status": "error",
            "error_message": sec_check.get(
                "output",
                sec_check.get("raw_error", "Security Violation")
            )
        }

    with tempfile.TemporaryDirectory() as temp_dir:
        source_file = os.path.join(temp_dir, "main.c")

        with open(source_file, "w", encoding="utf-8") as f:
            f.write(code)

        try:
            compile_process = subprocess.run(
                ["gcc", "-fsyntax-only", source_file],
                capture_output=True,
                text=True,
                timeout=5,
                preexec_fn=set_compile_limits
            )
        except subprocess.TimeoutExpired:
            return {
                "status": "error",
                "error_message": "編譯檢查超時"
            }

        if compile_process.returncode != 0:
            return {
                "status": "error",
                "error_message": compile_process.stderr
            }

        return {
            "status": "success",
            "error_message": ""
        }
    

def generate_execution_trace(code: str, input_data: str = "world\n10 20\n5\n"):
    """編譯並利用 GDB 產生程式碼的執行追蹤數據"""
    sec_check = check_code_security(code)
    if sec_check["status"] != "safe": 
        return {"status": "error", "message": sec_check["output"]}
    #  終端機魔法：強制關閉 C 語言的 stdout 緩衝區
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

                # 陣列超過追蹤上限時，將原因回傳前端
                if trace_data.get("status") == "error":
                    return {
                        "status": "error",
                        "message": trace_data.get(
                            "message",
                            "程式視覺化追蹤失敗"
                        )
                    }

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
        
def set_compile_limits():
    """
    限制 GCC 編譯器本身的資源 (防範編譯器炸彈)
    """
    MAX_MEM = 256 * 1024 * 1024  # 給 GCC 256MB 的記憶體，太多會被砍
    resource.setrlimit(resource.RLIMIT_AS, (MAX_MEM, MAX_MEM))
    resource.setrlimit(resource.RLIMIT_CPU, (10, 10)) # 限制編譯最多 10 秒

def set_custom_process_limits():
    """自由執行專用限制，避免學生大量輸出。"""

    # 1. 記憶體限制 64MB
    MAX_MEM = 64 * 1024 * 1024
    resource.setrlimit(
        resource.RLIMIT_AS,
        (MAX_MEM, MAX_MEM)
    )

    # 2. 自由執行最多實際產生 4KB 輸出
    resource.setrlimit(
        resource.RLIMIT_FSIZE,
        (CUSTOM_OUTPUT_LIMIT, CUSTOM_OUTPUT_LIMIT)
    )

    # 3. CPU 最多 3 秒
    MAX_CPU = 3
    resource.setrlimit(
        resource.RLIMIT_CPU,
        (MAX_CPU, MAX_CPU)
    )

    # 4. 禁止建立新程序
    resource.setrlimit(
        resource.RLIMIT_NPROC,
        (0, 0)
    )

    # 5. 降級 nobody
    os.setuid(65534)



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
    
    # 3. CPU 運算時間限制 (例如 3秒) - 底層防無窮迴圈
    MAX_CPU = 3
    resource.setrlimit(resource.RLIMIT_CPU, (MAX_CPU, MAX_CPU))
    
    # 4. 產生新程序數量限制 (0) - 防 Fork Bomb
    resource.setrlimit(resource.RLIMIT_NPROC, (0, 0))

    # 5. 降級為 nobody 用戶 (UID 65534)
    # 徹底剝奪讀取伺服器機密檔案的權限！
    os.setuid(65534)