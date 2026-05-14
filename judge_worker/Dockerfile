# judge_worker/Dockerfile
FROM python:3.10-slim

WORKDIR /app

# 安裝編譯與除錯工具 (坦克專用武裝)
RUN apt-get update && \
    apt-get install -y gcc libc-dev gdb && \
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt

COPY . .

# 開啟內部的 5001 Port 供 backend 呼叫
CMD ["uvicorn", "main1:app", "--host", "0.0.0.0", "--port", "5001"]