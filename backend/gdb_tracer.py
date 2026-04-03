# backend/gdb_tracer.py
import gdb
import json
import os
import re

trace_data = []
step_count = 0
MAX_STEPS = 1000

initial_states = {}
initialized_mask = {}

# 🌟 新增：一開始就讀取學生的原始碼，讓系統有能力比對語意
source_lines = []
if os.path.exists("main.c"):
    with open("main.c", "r", encoding="utf-8") as f:
        source_lines = f.readlines()

prev_line_no = None

gdb.execute("set pagination off")
gdb.execute("set confirm off")
gdb.execute("break main")

if os.path.exists("input.txt"):
    gdb.execute("run < input.txt > stdout.txt")
else:
    gdb.execute("run > stdout.txt")

def parse_gdb_val(v, t_code):
    try:
        if t_code == gdb.TYPE_CODE_FLT:
            s = f"{float(v):.5f}"
            if '.' in s: s = s.rstrip('0').rstrip('.')
            return s
        elif t_code == gdb.TYPE_CODE_INT:
            return int(v)
        else: return str(v)
    except: return str(v)

while step_count < MAX_STEPS:
    try:
        frame = gdb.selected_frame()
        sal = frame.find_sal()
        
        if sal.symtab and sal.symtab.filename.endswith("main.c"):
            line_no = sal.line
            
            # 🌟 取得「剛剛執行完」的那一行程式碼字串
            executed_code = ""
            if prev_line_no is not None and 1 <= prev_line_no <= len(source_lines):
                executed_code = source_lines[prev_line_no - 1]

            state = {}
            
            block = frame.block()
            while block and not block.is_global:
                for symbol in block:
                    if symbol.is_variable or symbol.is_argument:
                        try:
                            val = symbol.value(frame)
                            var_name = symbol.name
                            
                            # 🌟 核心判斷：變數名稱是否有出現在剛執行的那行程式碼中？
                            is_in_executed_line = False
                            if executed_code and re.search(r'\b' + re.escape(var_name) + r'\b', executed_code):
                                is_in_executed_line = True

                            # 🌟 新增：防止編譯器提早初始化未宣告的「未來變數」
                            # 透過 symbol.line 取得變數真正被宣告的行號
                            sym_line = symbol.line if hasattr(symbol, 'line') else 0
                            if sym_line > 0:
                                if prev_line_no is None:
                                    is_future_var = True # 還沒開始跑任何一行，全都是未來變數
                                else:
                                    is_future_var = (prev_line_no < sym_line) # 剛剛跑完的那行，還沒到達宣告行
                            else:
                                is_future_var = False

                            if val.type.code == gdb.TYPE_CODE_ARRAY:
                                arr_type = val.type.target()
                                length = int(val.type.sizeof / arr_type.sizeof)
                                current_raw = [parse_gdb_val(val[i], arr_type.code) for i in range(length)]
                                
                                if var_name not in initial_states:
                                    initial_states[var_name] = current_raw.copy()
                                    initialized_mask[var_name] = [False] * length
                                    
                                # 🌟 只有當程式碼已經「執行過」宣告行之後，才承認記憶體的改變 (阻擋編譯器偷跑)
                                if not is_future_var:
                                    for i in range(length):
                                        if current_raw[i] != initial_states[var_name][i]:
                                            initialized_mask[var_name][i] = True
                                        
                                # 特判：字串的 \0 結尾符號
                                is_char_array = (arr_type.code == gdb.TYPE_CODE_INT and arr_type.sizeof == 1)
                                if is_char_array:
                                    for i in range(1, length):
                                        if current_raw[i] == 0 and initialized_mask[var_name][i-1] and current_raw[i-1] != 0:
                                            initialized_mask[var_name][i] = True

                                # 🌟 強制顯示陣列的 0
                                if is_in_executed_line:
                                    # 1. 優先判斷是否為「整體初始化」 (例如 int arr[3] = {0}; 或 char str[] = "Hi";)
                                    if '=' in executed_code and ('{' in executed_code or '"' in executed_code):
                                        for i in range(length):
                                            initialized_mask[var_name][i] = True
                                    else:
                                        # 2. 如果不是整體初始化，才判斷是否為「單一元素賦值」 (例如 arr[0] = 0;)
                                        idx_match = re.search(r'\b' + re.escape(var_name) + r'\s*\[\s*(\d+)\s*\]\s*=', executed_code)
                                        if idx_match:
                                            try:
                                                idx = int(idx_match.group(1))
                                                if idx < length:
                                                    initialized_mask[var_name][idx] = True
                                            except: pass

                                display_array = []
                                for i in range(length):
                                    if not initialized_mask[var_name][i]:
                                        display_array.append("") 
                                    else:
                                        c_val = current_raw[i]
                                        if is_char_array:
                                            if c_val == 0: display_array.append(r"'\0'")
                                            elif isinstance(c_val, int) and 32 <= c_val <= 126: display_array.append(f"'{chr(c_val)}'")
                                            else: display_array.append(str(c_val))
                                        else: display_array.append(str(c_val))
                                state[var_name] = display_array
                                
                            else:
                                # 一般純量變數 (int, float, bool)
                                current_val = parse_gdb_val(val, val.type.code)
                                if var_name not in initial_states:
                                    initial_states[var_name] = current_val
                                    initialized_mask[var_name] = False
                                
                                # 🌟 只有當程式碼已經「執行過」宣告行之後，才承認記憶體的改變 (阻擋編譯器偷跑)
                                if not is_future_var:
                                    if current_val != initial_states[var_name]: 
                                        initialized_mask[var_name] = True
                                
                                # 🌟 強制顯示：就算值剛好跟垃圾值的 0 一樣，只要程式碼有提到它，就強制顯示出來！
                                if is_in_executed_line:
                                    initialized_mask[var_name] = True

                                if not initialized_mask[var_name]: state[var_name] = "" 
                                else: state[var_name] = current_val
                        except Exception: pass
                block = block.superblock
            
            # 讀取終端機輸出
            current_stdout = ""
            if os.path.exists("stdout.txt"):
                try:
                    with open("stdout.txt", "r", encoding="utf-8", errors="ignore") as f_out:
                        current_stdout = f_out.read()
                except: pass

            if not trace_data or trace_data[-1]["line"] != line_no or trace_data[-1]["state"] != state or trace_data[-1].get("stdout") != current_stdout:
                trace_data.append({ "line": line_no, "state": state, "stdout": current_stdout })
            
            # 紀錄這次的行號，留給下一步當作「剛執行完的程式碼」
            prev_line_no = line_no

        gdb.execute("next")
        step_count += 1
    except gdb.error: break

with open("trace_output.json", "w", encoding="utf-8") as f:
    json.dump({"trace": trace_data}, f)