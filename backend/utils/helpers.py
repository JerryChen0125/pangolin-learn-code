import re
import random
import string

def clean_json_string(raw_str: str) -> str:
    cleaned = raw_str.strip()
    # 用變數代替三個反引號，避開 Markdown 渲染器的 Bug
    bt = '`' * 3
    if cleaned.startswith(bt):
        # 清除開頭的 ``` 或 ```json
        cleaned = re.sub(r"^" + bt + r"(?:json)?\n", "", cleaned)
        # 清除結尾的 ```
        cleaned = re.sub(r"\n" + bt + r"$", "", cleaned)
    return cleaned.strip()

def generate_code(length=6) -> str:
    return ''.join(random.choices(string.digits, k=length))