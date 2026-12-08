"""判題機的靜態安全檢查：不需要 gcc，也不需要 root。"""
import pytest

from judge_core import check_code_security

SAFE = '#include <stdio.h>\nint main(){ printf("hi"); return 0; }'


def test_normal_code_is_safe():
    assert check_code_security(SAFE)["status"] == "safe"


@pytest.mark.parametrize(
    "code",
    [
        '#include <unistd.h>\nint main(){return 0;}',
        '#include <sys/socket.h>\nint main(){return 0;}',
        '#include <pthread.h>\nint main(){return 0;}',
    ],
)
def test_forbidden_headers_blocked(code):
    assert check_code_security(code)["status"] == "error"


@pytest.mark.parametrize(
    "code",
    [
        '#include <stdlib.h>\nint main(){ system("ls"); return 0; }',
        '#include <stdio.h>\nint main(){ fopen("/etc/passwd","r"); return 0; }',
        'int main(){ fork(); return 0; }',
    ],
)
def test_forbidden_functions_blocked(code):
    assert check_code_security(code)["status"] == "error"


def test_local_include_blocked():
    assert check_code_security('#include "../../etc/passwd"\nint main(){}')["status"] == "error"


def test_function_pointer_to_system_blocked_by_ast():
    code = '#include <stdlib.h>\nint main(){ int (*f)(const char*) = system; return 0; }'
    assert check_code_security(code)["status"] == "error"
