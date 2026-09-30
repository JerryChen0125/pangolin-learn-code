# backend/gdb_tracer.py
import gdb
import json
import os
import re

# ==========================================
# 程式視覺化：追蹤設定規則
# ==========================================
# 1. 最多追蹤 1000 次 GDB 執行步驟。
# 2. 單一陣列最多追蹤 256 個元素。
# 3. 同一執行步驟中，所有陣列合計最多 512 個元素。
# 4. 多維陣列的元素數量以所有維度的乘積計算。
# 5. 額外限制陣列佔用的位元組，避免大型結構體繞過元素數量限制。
# 6. 超過限制時停止本次視覺化，並回傳錯誤訊息。
# 7. 以上限制只適用於程式視覺化，不影響一般執行或正式判題。
# ==========================================

MAX_STEPS = 1000
MAX_ARRAY_ELEMENTS = 256
MAX_TOTAL_ARRAY_ELEMENTS = 512
MAX_ARRAY_BYTES = 16 * 1024
MAX_TOTAL_ARRAY_BYTES = 32 * 1024

trace_data = []
step_count = 0
trace_error = None

initial_states = {}
initialized_mask = {}

#  新增：一開始就讀取學生的原始碼，讓系統有能力比對語意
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

def parse_gdb_val(v, gdb_type):
    try:
        real_type = gdb_type.strip_typedefs()

        if real_type.code == gdb.TYPE_CODE_FLT:
            # float 約保留 7 位有效數字
            # double 約保留 15 位有效數字
            precision = 7 if real_type.sizeof <= 4 else 15
            return format(float(v), f".{precision}g")

        elif real_type.code == gdb.TYPE_CODE_INT:
            return int(v)

        return str(v)

    except:
        return str(v)

while step_count < MAX_STEPS:
    try:
        frame = gdb.selected_frame()
        sal = frame.find_sal()
        
        if sal.symtab and sal.symtab.filename.endswith("main.c"):
            line_no = sal.line
            
            #  取得「剛剛執行完」的那一行程式碼字串
            executed_code = ""
            if prev_line_no is not None and 1 <= prev_line_no <= len(source_lines):
                executed_code = source_lines[prev_line_no - 1]

            state = {}
            array_types = {}
            pointer_info = {}

            # 每個執行步驟都重新計算陣列追蹤量
            total_array_elements = 0
            total_array_bytes = 0

            block = frame.block()
            while block and not block.is_global and trace_error is None:
                for symbol in block:
                    if symbol.is_variable or symbol.is_argument:
                        try:
                            var_name = symbol.name
                            symbol_type = (
                                symbol.type.strip_typedefs()
                                if symbol.type
                                else None
                            )

                            # ==========================================
                            # 陣列追蹤安全檢查
                            # 必須在逐一讀取陣列元素之前執行
                            # ==========================================
                            if (
                                symbol_type is not None
                                and symbol_type.code == gdb.TYPE_CODE_ARRAY
                            ):
                                element_type = symbol_type.target().strip_typedefs()
                                # ==========================================
                                # 多維陣列限制
                                # ==========================================
                                # 目前前端僅支援一維陣列的記憶體格子。
                                # 多維陣列的元素本身仍是陣列，
                                # 因此必須在讀取元素前拒絕追蹤。
                                # 避免將 int a[3][4] 錯誤呈現為只有 3 格。
                                # ==========================================

                                if element_type.code == gdb.TYPE_CODE_ARRAY:
                                    trace_error = (
                                        f"陣列 {var_name} 是多維陣列，"
                                        "目前暫不支援多維陣列的程式視覺化"
                                    )
                                    break
                                # 多維陣列必須計算所有底層元素
                                leaf_type = element_type
                                while leaf_type.code == gdb.TYPE_CODE_ARRAY:
                                    leaf_type = leaf_type.target().strip_typedefs()

                                if leaf_type.sizeof <= 0:
                                    trace_error = f"無法確認陣列 {var_name} 的元素大小"
                                    break

                                element_count = (
                                    symbol_type.sizeof // leaf_type.sizeof
                                )
                                array_bytes = symbol_type.sizeof

                                if element_count > MAX_ARRAY_ELEMENTS:
                                    trace_error = (
                                        f"陣列 {var_name} 超過單一陣列的視覺化上限："
                                        f"{element_count} / {MAX_ARRAY_ELEMENTS} 個元素"
                                    )
                                    break

                                if (
                                    total_array_elements + element_count
                                    > MAX_TOTAL_ARRAY_ELEMENTS
                                ):
                                    trace_error = (
                                        "所有陣列的元素總數超過視覺化上限："
                                        f"{MAX_TOTAL_ARRAY_ELEMENTS} 個元素"
                                    )
                                    break

                                if array_bytes > MAX_ARRAY_BYTES:
                                    trace_error = (
                                        f"陣列 {var_name} 超過視覺化記憶體上限："
                                        f"{MAX_ARRAY_BYTES} 位元組"
                                    )
                                    break

                                if (
                                    total_array_bytes + array_bytes
                                    > MAX_TOTAL_ARRAY_BYTES
                                ):
                                    trace_error = (
                                        "所有陣列的記憶體總量超過視覺化上限："
                                        f"{MAX_TOTAL_ARRAY_BYTES} 位元組"
                                    )
                                    break

                                total_array_elements += element_count
                                total_array_bytes += array_bytes

                                # 提供前端判斷是否為真正的 char 陣列
                                array_types[var_name] = (
                                    "char"
                                    if str(element_type) == "char"
                                    else "other"
                                )

                            val = symbol.value(frame)
                            
                            #  核心判斷：變數名稱是否有出現在剛執行的那行程式碼中？
                            is_in_executed_line = False
                            if executed_code and re.search(r'\b' + re.escape(var_name) + r'\b', executed_code):
                                is_in_executed_line = True

                            #  新增：防止編譯器提早初始化未宣告的「未來變數」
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
                                current_raw = [
                                    parse_gdb_val(val[i], arr_type)
                                    for i in range(length)
                                ]
                                
                                if var_name not in initial_states:
                                    initial_states[var_name] = current_raw.copy()
                                    initialized_mask[var_name] = [False] * length
                                    
                                #  只有當程式碼已經「執行過」宣告行之後，才承認記憶體的改變 (阻擋編譯器偷跑)
                                if not is_future_var:
                                    for i in range(length):
                                        if current_raw[i] != initial_states[var_name][i]:
                                            initialized_mask[var_name][i] = True
                                        
                                # char 陣列本身不代表 C 字串。
                                # 只有能確認程式實際寫入 '\0' 時，才將終止字元視為已初始化。
                                is_char_array = (
                                    arr_type.code == gdb.TYPE_CODE_INT
                                    and arr_type.sizeof == 1
                                )

                                #  強制顯示陣列的 0
                                if is_in_executed_line:
                                    # 1. 嚴格判斷是否為「整體初始化」 (避開 if (arr[i] == 0) { 的誤判地雷)
                                    if re.search(r'\b' + re.escape(var_name) + r'\b\s*(\[.*?\])?\s*=\s*([{\"])', executed_code):
                                        for i in range(length):
                                            initialized_mask[var_name][i] = True
                                    else:
                                        # 2. 單一元素賦值
                                        idx_match = re.search(r'\b' + re.escape(var_name) + r'\s*\[\s*(\d+)\s*\]\s*=', executed_code)
                                        if idx_match:
                                            try:
                                                idx = int(idx_match.group(1))
                                                if idx < length:
                                                    initialized_mask[var_name][idx] = True
                                            except: pass
                                        # scanf("%s") / fgets() 會由函式自動補上 '\0'。
                                        # 只有確認這一行是字串輸入，才允許系統推導終止位置。
                                        if is_char_array and is_in_executed_line:
                                            is_scanf_string = bool(
                                                re.search(
                                                    r'\bscanf\s*\(\s*"[^"]*%[^"]*s',
                                                    executed_code
                                                )
                                            )

                                            is_fgets_string = bool(
                                                re.search(
                                                    r'\bfgets\s*\(\s*'
                                                    + re.escape(var_name)
                                                    + r'\s*,',
                                                    executed_code
                                                )
                                            )

                                            if is_scanf_string or is_fgets_string:
                                                terminator_index = -1

                                                for i in range(length):
                                                    if current_raw[i] == 0:
                                                        terminator_index = i
                                                        break

                                                # 至少要確認函式確實改動了字元資料，
                                                # 避免 scanf 失敗時把原本的垃圾值誤判成字串。
                                                if terminator_index > 0:
                                                    string_changed = any(
                                                        current_raw[i] != initial_states[var_name][i]
                                                        for i in range(terminator_index)
                                                    )

                                                    if string_changed:
                                                        for i in range(terminator_index + 1):
                                                            initialized_mask[var_name][i] = True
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
                                current_val = parse_gdb_val(val, val.type)
                                # ==========================================
                                # 指標額外資訊
                                # ==========================================
                                # state 仍保留原本位址字串，避免破壞現有前端。
                                # pointer_info 額外提供 *ptr 的內容供教學顯示。
                                if val.type.strip_typedefs().code == gdb.TYPE_CODE_PTR:
                                    target_value = None

                                    try:
                                        if int(val) != 0:
                                            target = val.dereference()

                                            target_value = parse_gdb_val(
                                                target,
                                                target.type
                                            )
                                    except:
                                        target_value = None

                                    pointer_info[var_name] = {
                                        "address": str(val),
                                        "target_value": target_value
                                    }

                                if var_name not in initial_states:
                                    initial_states[var_name] = current_val
                                    initialized_mask[var_name] = False
                                
                                #  只有當程式碼已經「執行過」宣告行之後，才承認記憶體的改變
                                if not is_future_var:
                                    if current_val != initial_states[var_name]: 
                                        initialized_mask[var_name] = True
                                
                                #  關鍵修復：如果是 scanf，絕對不強制曝光，避免讀取失敗導致垃圾值跑出來！
                                if is_in_executed_line and "scanf" not in executed_code:
                                    initialized_mask[var_name] = True

                                if not initialized_mask[var_name]: state[var_name] = "" 
                                else: state[var_name] = current_val
                        except Exception: pass
                block = block.superblock

            # 超過上限時，停止整次追蹤
            # 不回傳只有部分陣列資料的視覺化結果
            if trace_error is not None:
                break
            # 讀取終端機輸出
            current_stdout = ""
            if os.path.exists("stdout.txt"):
                try:
                    with open("stdout.txt", "r", encoding="utf-8", errors="ignore") as f_out:
                        current_stdout = f_out.read()
                except: pass

            if not trace_data or trace_data[-1]["line"] != line_no or trace_data[-1]["state"] != state or trace_data[-1].get("stdout") != current_stdout:
                trace_data.append({
                    "line": line_no,
                    "state": state,
                    "array_types": array_types,
                    "pointer_info": pointer_info,
                    "stdout": current_stdout
                })
            
            # 紀錄這次的行號，留給下一步當作「剛執行完的程式碼」
            prev_line_no = line_no

        gdb.execute("next")
        step_count += 1
    except gdb.error: break

with open("trace_output.json", "w", encoding="utf-8") as f:
    if trace_error is not None:
        json.dump({
            "status": "error",
            "message": trace_error,
            "trace": []
        }, f, ensure_ascii=False)
    else:
        json.dump({
            "status": "success",
            "trace": trace_data
        }, f, ensure_ascii=False)