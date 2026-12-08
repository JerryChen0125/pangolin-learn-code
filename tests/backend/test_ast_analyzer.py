from utils.ast_analyzer import analyze_c_code

SAMPLE = """
#include <stdio.h>
int main() {
    int i;
    for (i = 0; i < 3; i++) {
        if (i == 1) printf("%d", i);
    }
    while (0) {}
    return 0;
}
"""


def test_analyze_detects_structures():
    report = analyze_c_code(SAMPLE)
    assert "1 個 for 迴圈" in report
    assert "1 個 while 迴圈" in report
    assert "1 個 if 判斷式" in report
    assert "printf" in report


def test_analyze_empty_code():
    assert analyze_c_code("") == "無程式碼"


def test_analyze_broken_code_does_not_raise():
    assert "無法解析" in analyze_c_code("int main( {")
