# backend/Dockerfile
FROM python:3.10-slim

# 設定工作目錄
WORKDIR /app

RUN apt-get update && \
    apt-get install -y gcc libc-dev gdb && \
    rm -rf /var/lib/apt/lists/*

# 先複製 requirements.txt 以利用 Docker 快取機制
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 複製後端所有程式碼
COPY . .

# 預設啟動指令 (假設使用 Flask 或 FastAPI)
# 若使用 FastAPI 請改為 CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "5000", "--reload"]