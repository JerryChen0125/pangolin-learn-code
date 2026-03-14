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
    global KNOWLEDGE_CHUNKS, KNOWLEDGE_EMBEDDINGS
    if os.path.exists(CACHE_FILE):
        with open(CACHE_FILE, "rb") as f:
            cache_data = pickle.load(f)
            KNOWLEDGE_CHUNKS = cache_data["chunks"]
            KNOWLEDGE_EMBEDDINGS = cache_data["embeddings"]
        print(f"⚡ 成功從地端載入 {len(KNOWLEDGE_CHUNKS)} 個精華知識段落！")
    else:
        print("⚠️ 找不到 knowledge_cache.pkl！請先執行 build_vector_db.py 建立大腦。")

def cosine_similarity(v1, v2):
    return np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2))

async def retrieve_knowledge_vector(user_message: str, top_k: int = 3) -> str:
    if not KNOWLEDGE_CHUNKS or not KNOWLEDGE_EMBEDDINGS:
        return "⚠️ 地端大腦尚未建置，無法提供參考資料。"

    try:
        response = await client.embeddings.create(
            input=user_message,
            model="text-embedding-3-small"
        )
        # 學生發問的向量也要轉成 float16 才能跟資料庫比對
        query_embedding = np.array(response.data[0].embedding, dtype=np.float16)

        scored_chunks = []
        for i, chunk_emb in enumerate(KNOWLEDGE_EMBEDDINGS):
            score = cosine_similarity(query_embedding, chunk_emb)
            scored_chunks.append((score, KNOWLEDGE_CHUNKS[i]))

        scored_chunks.sort(key=lambda x: x[0], reverse=True)
        best_chunks = [chunk for score, chunk in scored_chunks[:top_k]]

        return "\n\n---\n\n".join(best_chunks)
    except Exception as e:
        print(f"檢索錯誤: {e}")
        return "⚠️ 大腦檢索時發生錯誤。"