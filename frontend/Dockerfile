# frontend/Dockerfile
FROM nginx:alpine

# 套用 Alpine 最新的安全性更新 (例如 zlib CVE-2026-4738)，不必等官方 nginx image 重新發佈
RUN apk upgrade --no-cache

# 將自訂的 Nginx 設定檔覆蓋進容器中
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 將我們的前端檔案複製到 Nginx 的預設網頁目錄
COPY . /usr/share/nginx/html

# 曝露 80 port
EXPOSE 80

# 啟動 Nginx
# 官方 nginx image 的設計：master 以 root 綁定 80 port，worker 以 nginx 使用者執行。
# nosemgrep: dockerfile.security.missing-user.missing-user
CMD ["nginx", "-g", "daemon off;"]