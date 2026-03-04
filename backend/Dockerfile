# backend/Dockerfile
FROM python:3.10-slim

# 設定工作目錄
WORKDIR /app

# 安裝 C 語言與 Java 編譯環境 (供 judge.py 使用)
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    default-jdk \
    && rm -rf /var/lib/apt/lists/*

# 先複製 requirements.txt 以利用 Docker 快取機制
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 複製後端所有程式碼
COPY . .

# 預設啟動指令 (假設使用 Flask 或 FastAPI)
# 若使用 FastAPI 請改為 CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "5000"]
CMD ["python", "app.py"]