from flask import Flask
from flask_cors import CORS
from routes import bp

app = Flask(__name__)
# 允許所有來源的跨網域請求 (CORS)，這樣前端才能打 API 給後端
CORS(app)

# 註冊我們規劃好的路由
app.register_blueprint(bp)

if __name__ == '__main__':
    # host='0.0.0.0' 是為了讓 Docker 容器外的本機也能連線
    app.run(host='0.0.0.0', port=5000, debug=True)