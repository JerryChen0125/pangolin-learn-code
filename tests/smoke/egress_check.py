"""在 judge-worker pod 內執行：確認判題機「連不到」外部網路（NetworkPolicy 有生效）。

用法：kubectl exec -i deploy/judge-worker -- python - < tests/smoke/egress_check.py
回傳 0 = 已隔離（正確）；回傳 1 = 可以連外（隔離失效）。
"""
import socket
import sys

reachable = []

# 1. DNS 查詢應該失敗
try:
    socket.getaddrinfo("github.com", 443)
    reachable.append("DNS 查詢 github.com 成功")
except OSError:
    pass

# 2. 直接連外部 IP 應該失敗
for host, port in [("1.1.1.1", 443), ("8.8.8.8", 53)]:
    try:
        with socket.create_connection((host, port), timeout=5):
            reachable.append(f"可以連到 {host}:{port}")
    except OSError:
        pass

if reachable:
    print("❌ 判題機沒有被隔離：", "; ".join(reachable))
    sys.exit(1)
print("✅ 判題機對外網路已被阻擋")
