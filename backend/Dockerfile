# backend/Dockerfile
# Python 3.10 已於 2026/10 停止維護 (EOL)，不再有安全性修補，改用 3.11 (維護到 2027/10)
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

# 設定工作目錄
WORKDIR /app

# 安裝 PostgreSQL 用戶端工具 (提供 pg_dump 與 psql 指令，給備份功能使用)
RUN apt-get update && \
    apt-get install -y --no-install-recommends postgresql-client && \
    rm -rf /var/lib/apt/lists/*

# 先複製 requirements.txt 以利用 Docker 快取機制
COPY requirements.txt .

# 先安裝 CPU 版 torch (2.11.0+cpu)，避免 pip 從 PyPI 抓 CUDA 版 (會多出好幾 GB)。
# torch 本體從 PyTorch CPU 來源下載；它的相依套件 (typing-extensions 等) 從 PyPI 下載，
# 因為 PyTorch 來源上的部分相依套件 metadata 有問題，單獨使用會安裝失敗。
# 之後安裝 requirements.txt 時，torch==2.11.0 已被 2.11.0+cpu 滿足，不會重裝。
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install "torch==2.11.0+cpu" \
        --index-url https://download.pytorch.org/whl/cpu \
        --extra-index-url https://pypi.org/simple && \
    pip install -r requirements.txt && \
    python -c "import torch; assert not torch.cuda.is_available() and '+cpu' in torch.__version__, torch.__version__; print('torch', torch.__version__)"

# 複製後端所有程式碼
COPY . .

EXPOSE 5000

# 正式/測試環境啟動指令 (本機開發的 --reload 改由 docker-compose.yml 的 command 指定)
# 目前以 root 執行：docker-compose 的 hf_cache/備份 volume 與 k8s PVC 都以 root 掛載。
# TODO: 之後可改成非 root 使用者並調整 HF_HOME 與 volume 權限。
# nosemgrep: dockerfile.security.missing-user.missing-user
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "5000"]
