# backend/routes.py
from flask import Blueprint, jsonify, render_template

bp = Blueprint('main', __name__)

@bp.route('/')
def index():
    # 因為是 SPA 加上 Nginx，通常 index.html 由 Nginx 處理
    # 這裡預留 API 測試
    return jsonify({"message": "Welcome to Pangolin Learn Code API"})

# 1. 登入路由
@bp.route('/api/auth/login', methods=['POST'])
def login():
    return jsonify({"status": "TODO", "message": "登入功能開發中"})

# 2. 功能介紹路由
@bp.route('/api/intro', methods=['GET'])
def get_intro():
    return jsonify({"content": "穿山甲助教將引導你學習 C 語言..."})

# 3. 開始刷題 (取得題目列表)
@bp.route('/api/levels', methods=['GET'])
def get_levels():
    return jsonify({"levels": []}) # 回傳資料庫中的關卡

# 4. 櫻花商店 (道具清單)
@bp.route('/api/shop', methods=['GET'])
def get_shop_items():
    return jsonify({
        "items": [
            {"id": 1, "name": "初級肥料", "price": 50},
            {"id": 2, "name": "中級肥料", "price": 150}
        ]
    })

# 5. 排行榜
@bp.route('/api/leaderboard', methods=['GET'])
def get_leaderboard():
    return jsonify({"rankings": []})