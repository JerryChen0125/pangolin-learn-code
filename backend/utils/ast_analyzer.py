from pycparser import c_parser, c_ast
import re

class CodeVisitor(c_ast.NodeVisitor):
    """這是一個巡邏員，專門爬樹尋找特定的語法結構"""
    def __init__(self):
        self.structures = {
            "for_loops": 0,
            "while_loops": 0,
            "if_statements": 0,
            "function_calls": []
        }

    def visit_For(self, node):
        self.structures["for_loops"] += 1
        self.generic_visit(node) # 繼續往下爬

    def visit_While(self, node):
        self.structures["while_loops"] += 1
        self.generic_visit(node)

    def visit_If(self, node):
        self.structures["if_statements"] += 1
        self.generic_visit(node)

    def visit_FuncCall(self, node):
        # 抓出學生呼叫了哪些函數 (防範 system() 等惡意指令)
        if isinstance(node.name, c_ast.ID):
            self.structures["function_calls"].append(node.name.name)
        self.generic_visit(node)

def analyze_c_code(code_str: str):
    """
    接收學生的 C 程式碼，移除 include 後進行 AST 解析。
    回傳該程式碼的結構特徵分析報告。
    """
    if not code_str:
        return "無程式碼"

    # 1. 拔除 #include (因為 pycparser 解析純邏輯不需要系統標頭檔)
    clean_code = re.sub(r'#include\s*<.*?>', '', code_str)
    clean_code = re.sub(r'#include\s*".*?"', '', clean_code)
    
    # 為了讓 pycparser 認識標準類型，我們給它一點假提示
    fake_typedefs = "typedef int size_t; typedef int bool;\n"
    clean_code = fake_typedefs + clean_code

    parser = c_parser.CParser()
    
    try:
        # 2. 生成抽象語法樹 (AST)
        ast = parser.parse(clean_code)
        
        # 3. 派出巡邏員去爬樹
        visitor = CodeVisitor()
        visitor.visit(ast)
        
        # 4. 產出報告
        report = []
        if visitor.structures["for_loops"] > 0:
            report.append(f"使用了 {visitor.structures['for_loops']} 個 for 迴圈")
        if visitor.structures["while_loops"] > 0:
            report.append(f"使用了 {visitor.structures['while_loops']} 個 while 迴圈")
        if visitor.structures["if_statements"] > 0:
            report.append(f"使用了 {visitor.structures['if_statements']} 個 if 判斷式")
        
        funcs = set(visitor.structures["function_calls"])
        if funcs:
            report.append(f"呼叫了函數: {', '.join(funcs)}")
            
        return " | ".join(report) if report else "未偵測到特殊結構"

    except Exception as e:
        # 如果學生寫了完全無法編譯的爛 Code，AST 解析會失敗，我們優雅地捕捉它
        return f"語法破碎無法解析 AST (可能嚴重漏字或括號不對稱)"

# 你可以在終端機直接執行這個檔案來測試看看！
if __name__ == "__main__":
    test_code = """
    #include <stdio.h>
    int main() {
        for(int i=0; i<10; i++) {
            printf("Hello");
        }
        return 0;
    }
    """
    print("AST 分析結果:", analyze_c_code(test_code))