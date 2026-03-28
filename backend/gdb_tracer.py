# backend/gdb_tracer.py
import gdb
import json
import os

trace_data = []
step_count = 0
MAX_STEPS = 1000

initial_states = {}
initialized_mask = {}

gdb.execute("set pagination off")
gdb.execute("set confirm off")
gdb.execute("break main")

# 讓 GDB 讀取我們塞入的假輸入
if os.path.exists("input.txt"):
    gdb.execute("run < input.txt")
else:
    gdb.execute("run")

# 🌟 新增：專門處理變數數值解析的函數 (特別處理浮點數過長的問題)
def parse_gdb_val(v, t_code):
    try:
        if t_code == gdb.TYPE_CODE_FLT:
            # 格式化為小數點後 5 位，並移除尾部多餘的 0 和小數點
            s = f"{float(v):.5f}"
            if '.' in s:
                s = s.rstrip('0').rstrip('.')
            return s
        elif t_code == gdb.TYPE_CODE_INT:
            return int(v)
        else:
            return str(v)
    except:
        return str(v)

while step_count < MAX_STEPS:
    try:
        frame = gdb.selected_frame()
        sal = frame.find_sal()
        
        # 只記錄 main.c 裡面的狀態
        if sal.symtab and sal.symtab.filename.endswith("main.c"):
            line_no = sal.line
            state = {}
            
            block = frame.block()
            while block and not block.is_global:
                for symbol in block:
                    if symbol.is_variable or symbol.is_argument:
                        try:
                            val = symbol.value(frame)
                            var_name = symbol.name
                            
                            if val.type.code == gdb.TYPE_CODE_ARRAY:
                                arr_type = val.type.target()
                                length = int(val.type.sizeof / arr_type.sizeof)
                                
                                # 🌟 使用新的解析函數，確保陣列內的浮點數也被漂亮格式化
                                current_raw = [parse_gdb_val(val[i], arr_type.code) for i in range(length)]
                                
                                if var_name not in initial_states:
                                    initial_states[var_name] = current_raw.copy()
                                    initialized_mask[var_name] = [False] * length
                                    
                                for i in range(length):
                                    if current_raw[i] != initial_states[var_name][i]:
                                        initialized_mask[var_name][i] = True
                                        
                                display_array = []
                                is_char_array = (arr_type.code == gdb.TYPE_CODE_INT and arr_type.sizeof == 1)
                                
                                for i in range(length):
                                    if not initialized_mask[var_name][i]:
                                        display_array.append("") 
                                    else:
                                        c_val = current_raw[i]
                                        if is_char_array:
                                            if c_val == 0:
                                                display_array.append(r"'\0'")
                                            elif isinstance(c_val, int) and 32 <= c_val <= 126:
                                                display_array.append(f"'{chr(c_val)}'")
                                            else:
                                                display_array.append(str(c_val))
                                        else:
                                            display_array.append(str(c_val))
                                            
                                state[var_name] = display_array

                            else:
                                # 🌟 純量變數使用新函數解析
                                current_val = parse_gdb_val(val, val.type.code)
                                    
                                if var_name not in initial_states:
                                    initial_states[var_name] = current_val
                                    initialized_mask[var_name] = False
                                    
                                if current_val != initial_states[var_name]:
                                    initialized_mask[var_name] = True
                                    
                                if not initialized_mask[var_name]:
                                    state[var_name] = "" 
                                else:
                                    state[var_name] = current_val
                                    
                        except Exception:
                            pass
                block = block.superblock
            
            # 過濾重複記錄
            if not trace_data or trace_data[-1]["line"] != line_no or trace_data[-1]["state"] != state:
                trace_data.append({
                    "line": line_no,
                    "state": state
                })
            
        gdb.execute("next")
        step_count += 1
        
    except gdb.error:
        break

with open("trace_output.json", "w", encoding="utf-8") as f:
    json.dump({"trace": trace_data}, f)