# frontend/Dockerfile
FROM nginx:alpine

# 將自訂的 Nginx 設定檔覆蓋進容器中
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 將我們的前端檔案複製到 Nginx 的預設網頁目錄
COPY . /usr/share/nginx/html

# 曝露 80 port
EXPOSE 80

# 啟動 Nginx
CMD ["nginx", "-g", "daemon off;"]