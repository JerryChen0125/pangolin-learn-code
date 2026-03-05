# backend/routes.py
from flask import Blueprint, jsonify, request

bp = Blueprint('main', __name__)

@bp.route('/')
def index():
    # SPA + Nginx 通常由 Nginx 回 index.html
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
    return jsonify({"levels": []})

# 4. 櫻花商店 (道具清單) —— 目前只需要初級肥料
@bp.route('/api/shop', methods=['GET'])
def get_shop_items():
    return jsonify({
        "items": [
            {"id": 1, "name": "初級肥料", "price": 50}
        ]
    })

# 5. 排行榜
@bp.route('/api/leaderboard', methods=['GET'])
def get_leaderboard():
    """
    回傳格式：
    { "rankings": [ {rank, username, score}, ... ] }
    """
    limit = request.args.get("limit", default=50, type=int)
    limit = max(1, min(limit, 200))

    rankings = [
        {"rank": 1, "username": "蔡不拉機", "score": 999},
        {"rank": 2, "username": "使用者B", "score": 666},
        {"rank": 3, "username": "使用者C", "score": 520},
        {"rank": 4, "username": "使用者D", "score": 300},
        {"rank": 5, "username": "使用者E", "score": 200},
    ][:limit]

    return jsonify({"rankings": rankings})