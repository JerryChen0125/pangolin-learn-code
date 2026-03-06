# backend/routes.py
import os
from flask import Blueprint, jsonify, request
from dotenv import load_dotenv
from openai import OpenAI  
from judge import run_c_code

bp = Blueprint('main', __name__)
client = OpenAI()

# ==========================================
# 首頁與系統 API (原本的 5 個按鈕功能)
# ==========================================
@bp.route('/')
def index():
    return jsonify({"message": "Welcome to Pangolin Learn Code API"})

@bp.route('/api/auth/login', methods=['POST'])
def login():
    return jsonify({"status": "TODO", "message": "登入功能開發中"})

@bp.route('/api/intro', methods=['GET'])
def get_intro():
    return jsonify({"content": "穿山甲助教將引導你學習 C 語言..."})

@bp.route('/api/levels', methods=['GET'])
def get_levels():
    return jsonify({"levels": []})

@bp.route('/api/shop', methods=['GET'])
def get_shop_items():
    return jsonify({
        "items": [
            {"id": 1, "name": "初級肥料", "price": 50},
            {"id": 2, "name": "中級肥料", "price": 150}
        ]
    })

@bp.route('/api/leaderboard', methods=['GET'])
def get_leaderboard():
    return jsonify({"rankings": []})

# ==========================================
# 遊戲關卡 API (真正的判題功能)
# ==========================================
@bp.route('/api/judge', methods=['POST'])
def judge_code():
    data = request.get_json()
    code = data.get('code', '')

    # 如果前端傳來空字串
    if not code.strip():
        return jsonify({
            "status": "error",
            "output": "程式碼不能為空喔！",
            "time": "0.00s"
        })

    # 將程式碼丟進引擎，獲得真實的執行結果！
    result = run_c_code(code)
    
    return jsonify(result)

# AI 穿山甲助教聊天 API 
@bp.route('/api/chat', methods=['POST'])
def chat_with_ai():
    data = request.get_json()
    user_message = data.get('message', '')

    if not user_message:
        return jsonify({"error": "請輸入訊息！"}), 400

    try:
        # 呼叫 GPT 模型 (你可以改成 gpt-4o 或 gpt-3.5-turbo)
        response = client.chat.completions.create(
            model="gpt-3.5-turbo", 
            messages=[
                {
                    "role": "system", 
                    "content": "你是一位名叫「穿山甲助教」的 C 語言程式導師。你的個性溫和、充滿鼓勵、會用可愛的語氣說話。請用繁體中文回答。最重要的一點：當學生問問題或報錯時，【絕對不要】直接給出完整的正確程式碼。你必須用引導、舉例、反問的方式，幫助學生自己思考出答案。"
                },
                {
                    "role": "user", 
                    "content": user_message
                }
            ],
            temperature=0.7 # 稍微給點創意，但不要太跳脫
        )
        
        # 取得 GPT 回傳的文字
        ai_reply = response.choices[0].message.content
        return jsonify({"reply": ai_reply})

    except Exception as e:
        # 如果 API Key 錯誤或額度用盡，會在這裡報錯
        return jsonify({"error": f"AI 大腦暫時斷線了：{str(e)}"}), 500