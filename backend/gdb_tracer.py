# backend/gdb_tracer.py
import gdb
import json
import os

trace_data = []
step_count = 0
MAX_STEPS = 1000

gdb.execute("set pagination off")
gdb.execute("set confirm off")
gdb.execute("break main")

# 讓 GDB 讀取我們塞入的假輸入，防止 scanf 卡死
if os.path.exists("input.txt"):
    gdb.execute("run < input.txt")
else:
    gdb.execute("run")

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
                            # 基本型態解析
                            if val.type.code == gdb.TYPE_CODE_ARRAY:
                                arr_type = val.type.target()
                                length = int(val.type.sizeof / arr_type.sizeof)
                                
                                # 判斷是否為「字元陣列 (char array)」
                                if arr_type.code == gdb.TYPE_CODE_INT and arr_type.sizeof == 1:
                                    char_array = []
                                    for i in range(length):
                                        c_val = int(val[i])
                                        if c_val == 0:
                                            char_array.append("") # 🌟 這裡原本是 r"'\0'"，現在改成空字串
                                        elif 32 <= c_val <= 126:
                                            char_array.append(f"'{chr(c_val)}'") 
                                        else:
                                            char_array.append("") # 垃圾值也維持空白
                                    state[symbol.name] = char_array
                                else:
                                    # 一般整數陣列
                                    state[symbol.name] = [int(val[i]) for i in range(length)]
                                    
                            elif val.type.code == gdb.TYPE_CODE_INT:
                                state[symbol.name] = int(val)
                            else:
                                state[symbol.name] = str(val)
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