# backend/rag.py
import os
import pickle
import numpy as np
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

KNOWLEDGE_CHUNKS = []
KNOWLEDGE_EMBEDDINGS = []
CACHE_FILE = "/app/knowledge_cache.pkl"

async def init_knowledge_base():
    """只負責讀取已經建置好的快取檔，不負責聯網轉換"""
    global KNOWLEDGE_CHUNKS, KNOWLEDGE_EMBEDDINGS
    
    if os.path.exists(CACHE_FILE):
        print("⚡ 發現巨量知識庫快取檔！載入中...")
        with open(CACHE_FILE, "rb") as f:
            cache_data = pickle.load(f)
            KNOWLEDGE_CHUNKS = cache_data["chunks"]
            KNOWLEDGE_EMBEDDINGS = cache_data["embeddings"]
        print(f"✅ 成功載入 {len(KNOWLEDGE_CHUNKS)} 個知識段落！伺服器已武裝完畢。")
    else:
        print("⚠️ 警告：找不到 knowledge_cache.pkl！")
        print("請開啟終端機，手動執行 `docker exec -it pangolin_backend python build_vector_db.py` 來建立知識庫。")

def cosine_similarity(v1, v2):
    return np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))

async def retrieve_knowledge_vector(user_message: str, top_k: int = 3) -> str:
    if not KNOWLEDGE_CHUNKS or not KNOWLEDGE_EMBEDDINGS:
        return "⚠️ 目前知識庫尚未建置完成，無法提供官方文檔參考。"

    response = await client.embeddings.create(
        input=user_message,
        model="text-embedding-3-small"
    )
    query_embedding = np.array(response.data[0].embedding)

    scored_chunks = []
    for i, chunk_emb in enumerate(KNOWLEDGE_EMBEDDINGS):
        score = cosine_similarity(query_embedding, chunk_emb)
        scored_chunks.append((score, KNOWLEDGE_CHUNKS[i]))

    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    best_chunks = [chunk for score, chunk in scored_chunks[:top_k]]

    return "\n\n---\n\n".join(best_chunks)