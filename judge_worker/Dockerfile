# judge_worker/Dockerfile
# Python 3.10 已於 2026/10 停止維護 (EOL)，不再有安全性修補，改用 3.11 (維護到 2027/10)
FROM python:3.11-slim

WORKDIR /app

# 安裝編譯與除錯工具 (坦克專用武裝)
RUN apt-get update && \
    apt-get install -y gcc libc-dev gdb && \
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt

COPY . .

# 開啟內部的 5001 Port 供 backend 呼叫
# 判題機需要 root：judge_core 會在執行學生程式前 setuid(65534) 降級成 nobody。
# 網路隔離由 k8s NetworkPolicy 負責 (k8s/base/networkpolicy.yaml)。
# nosemgrep: dockerfile.security.missing-user.missing-user
CMD ["uvicorn", "main1:app", "--host", "0.0.0.0", "--port", "5001"]