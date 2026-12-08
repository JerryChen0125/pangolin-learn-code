"""實際編譯並執行 C 程式。

judge_core 執行學生程式前會 setuid 成 nobody，所以需要 root 權限與 gcc。
CI 會用 sudo 執行這組測試；一般使用者本機執行時會自動略過。
"""
import os
import shutil

import pytest

from judge_core import run_c_code, run_c_code_with_testcases

pytestmark = pytest.mark.skipif(
    os.geteuid() != 0 or shutil.which("gcc") is None,
    reason="需要 root 與 gcc（CI 會用 sudo 執行）",
)

HELLO = '#include <stdio.h>\nint main(){ printf("hello"); return 0; }'
ADD = '#include <stdio.h>\nint main(){ int a,b; scanf("%d %d",&a,&b); printf("%d\\n",a+b); return 0; }'


def test_run_hello_world():
    result = run_c_code(HELLO)
    assert result["status"] == "success"
    assert result["output"] == "hello"


def test_compile_error_reported():
    result = run_c_code("int main( { return 0; }")
    assert result["status"] == "error"
    assert "編譯錯誤" in result["output"]


def test_infinite_loop_times_out():
    result = run_c_code("int main(){ while(1){} return 0; }", timeout_seconds=1)
    assert result["status"] == "error"


def test_testcases_all_pass():
    cases = [
        {"input_data": "1 2\n", "output_data": "3"},
        {"input_data": "10 20\n", "output_data": "30"},
    ]
    result = run_c_code_with_testcases(ADD, cases)
    assert result["status"] == "success", result
