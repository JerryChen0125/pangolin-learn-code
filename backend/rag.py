# backend/rag.py
import os
import pickle
import numpy as np
import re
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

if os.path.exists("/knowledge"):
    BASE_DIR = "/app"
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

CACHE_FILE = os.path.join(BASE_DIR, "knowledge_cache.pkl")

KNOWLEDGE_CHUNKS = []
KNOWLEDGE_EMBEDDINGS = []

async def init_knowledge_base():
    global KNOWLEDGE_CHUNKS, KNOWLEDGE_EMBEDDINGS
    if os.path.exists(CACHE_FILE):
        with open(CACHE_FILE, "rb") as f:
            cache_data = pickle.load(f)
            KNOWLEDGE_CHUNKS = cache_data["chunks"]
            KNOWLEDGE_EMBEDDINGS = cache_data["embeddings"]
        print(f"⚡ 成功載入 {len(KNOWLEDGE_CHUNKS)} 個知識區塊！")
    else:
        print(f"⚠️ 找不到快取檔：{CACHE_FILE}")
def cosine_similarity(v1, v2):
    return np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))

# 🌟 底層核心搜尋函數 (加入 filter_type 篩選機制)
async def _search_vectors(query: str, top_k: int, filter_type: str = None):
    if not KNOWLEDGE_CHUNKS or not KNOWLEDGE_EMBEDDINGS:
        return []

    try:
        response = await client.embeddings.create(
            input=query,
            model="text-embedding-3-small"
        )
        query_embedding = np.array(response.data[0].embedding, dtype=np.float16)

        scored_chunks = []
        for i, chunk_emb in enumerate(KNOWLEDGE_EMBEDDINGS):
            chunk_data = KNOWLEDGE_CHUNKS[i]
            
            # 如果有指定類別 (例如只找 'link')，就不符合的直接跳過
            if filter_type and chunk_data.get("type") != filter_type:
                continue
                
            score = cosine_similarity(query_embedding, chunk_emb)
            scored_chunks.append((score, chunk_data))

        scored_chunks.sort(key=lambda x: x[0], reverse=True)
        return [chunk for score, chunk in scored_chunks[:top_k]]
    except Exception as e:
        print(f"檢索錯誤: {e}")
        return []

# ==========================================
# 🚀 應用情境 1：儀表板專用 (抓取推薦連結)
# ==========================================
async def get_links_for_dashboard(error_summary: str):
    """給儀表板用的：只去 'link' 區塊搜尋，並用正則表達式把網址挖出來"""
    print(f"🔍 正在為儀表板搜尋相關連結...")
    
    # top_k=1 代表只拿最符合的那一個大分類
    best_chunks = await _search_vectors(error_summary, top_k=1, filter_type="link")
    
    trusted_links = []
    if best_chunks:
        best_match = best_chunks[0]
        # 用正則表達式把 Markdown 裡的網址抓出來
        urls = re.findall(r'(https?://[^\s]+)', best_match["content"])
        
        # 組合成前端儀表板需要的格式 (最多拿前兩個)
        if len(urls) >= 1:
            trusted_links.append({"title": f"{best_match['title']} (W3Schools)", "url": urls[0]})
        if len(urls) >= 2:
            trusted_links.append({"title": f"{best_match['title']} (良葛格)", "url": urls[1]})
            
    return trusted_links

# ==========================================
# 🚀 應用情境 2：AI 家教專用 (抓取教材內文)
# ==========================================
async def get_context_for_tutor(student_query: str, top_k: int = 2) -> str:
    """給 AI 助教用的：去 'tutor' 區塊搜尋，回傳完整的教材文字給 AI 參考"""
    print(f"🔍 正在為 AI 家教搜尋相關教材...")
    
    best_chunks = await _search_vectors(student_query, top_k=top_k, filter_type="tutor")
    
    if not best_chunks:
        return "⚠️ 查無相關教材。"
        
    return "\n\n---\n\n".join([c["content"] for c in best_chunks])