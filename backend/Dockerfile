#backend/Dockerfile
FROM python:3.10-slim

# 設定工作目錄
WORKDIR /app

# 🌟 新增：安裝 PostgreSQL 用戶端工具 (提供 pg_dump 與 psql 指令)
RUN apt-get update && \
    apt-get install -y postgresql-client && \
    rm -rf /var/lib/apt/lists/*

# 先複製 requirements.txt 以利用 Docker 快取機制
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt

# 複製後端所有程式碼
COPY . .

# 預設啟動指令
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "5000", "--reload"]