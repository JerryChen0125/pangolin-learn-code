"""在 backend pod 內執行：確認 backend → judge-worker 的連線與編譯執行都正常。

用法：kubectl exec -i deploy/backend -- python - < tests/smoke/judge_check.py
"""
import os
import sys

import requests

JUDGE_URL = os.getenv("JUDGE_URL", "http://judge-worker:5001")
CODE = '#include <stdio.h>\nint main(){ printf("pangolin-ok"); return 0; }'

resp = requests.post(f"{JUDGE_URL}/run-code", json={"code": CODE}, timeout=20)
data = resp.json()
print("judge 回應：", data)

if data.get("status") != "success" or data.get("output") != "pangolin-ok":
    print("❌ 判題機 smoke test 失敗")
    sys.exit(1)
print("✅ 判題機 smoke test 通過")
