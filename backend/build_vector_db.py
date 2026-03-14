# backend/build_vector_db.py
import os
import pickle
import asyncio
import numpy as np
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

KNOWLEDGE_DIR = "/app/knowledge"
CACHE_FILE = "/app/knowledge_cache.pkl"

async def build_local_db():
    print("========================================")
    print("🚀 啟動 AI 助教地端大腦建置工具 (輕量極速版)")
    print("========================================")
    
    chunks = []
    if os.path.exists(KNOWLEDGE_DIR):
        for root, dirs, files in os.walk(KNOWLEDGE_DIR):
            for file in files:
                if file.endswith(".md"):
                    with open(os.path.join(root, file), 'r', encoding='utf-8') as f:
                        # 以雙換行符號切分段落
                        for p in f.read().split('\n\n'):
                            if len(p.strip()) > 20:
                                chunks.append(p.strip())
                                
    total = len(chunks)
    if total == 0:
        print("⚠️ 找不到任何教材檔案！")
        return

    print(f"✅ 成功讀取 {total} 個精華知識段落，準備呼叫 OpenAI 進行大腦升級...")
    
    try:
        # 50 篇教材通常不到 1000 個段落，可以直接一次送給 OpenAI
        response = await client.embeddings.create(
            input=chunks,
            model="text-embedding-3-small"
        )
        
        # 轉成 float16 節省記憶體空間
        embeddings = [np.array(item.embedding, dtype=np.float16) for item in response.data]
        
        # 寫入本地的實體檔案
        with open(CACHE_FILE, "wb") as f:
            pickle.dump({"chunks": chunks, "embeddings": embeddings}, f)
            
        print("🎉 太棒了！地端知識庫 .pkl 檔案已成功建立，你的 AI 助教隨時可以上工！")
        
    except Exception as e:
        print(f"❌ 轉換過程中發生錯誤：{e}")

if __name__ == "__main__":
    asyncio.run(build_local_db())