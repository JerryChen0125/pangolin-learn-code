# frontend/Dockerfile
FROM nginx:alpine

# 將我們的前端檔案複製到 Nginx 的預設網頁目錄
COPY . /usr/share/nginx/html

# 曝露 80 port
EXPOSE 80

# 啟動 Nginx
CMD ["nginx", "-g", "daemon off;"]