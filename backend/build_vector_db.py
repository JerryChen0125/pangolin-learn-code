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
BATCH_SIZE = 500  # 每次處理 500 個段落，避免單次請求過大

async def build_db():
    print("========================================")
    print("🚀 啟動巨量知識庫向量化建置工具")
    print("========================================")
    
    print("🔍 正在地毯式掃描 Markdown 檔案...")
    chunks = []
    if os.path.exists(KNOWLEDGE_DIR):
        for root, dirs, files in os.walk(KNOWLEDGE_DIR):
            for file in files:
                if file.endswith(".md"):
                    with open(os.path.join(root, file), 'r', encoding='utf-8') as f:
                        for p in f.read().split('\n\n'):
                            if len(p.strip()) > 20:
                                chunks.append(p.strip())
    
    total = len(chunks)
    if total == 0:
        print("⚠️ 找不到任何教材檔案！程式結束。")
        return

    print(f"✅ 總共擷取到 {total} 個知識段落！")
    print(f"⏳ 預計將分為 {total // BATCH_SIZE + 1} 個批次傳送，請耐心等候...")

    embeddings = []
    
    for i in range(0, total, BATCH_SIZE):
        batch = chunks[i : i + BATCH_SIZE]
        retry_count = 0
        
        # 加上容錯重試機制：如果遇到 OpenAI 流量限制 (RateLimit) 就等 10 秒再試
        while retry_count < 5:
            try:
                response = await client.embeddings.create(
                    input=batch,
                    model="text-embedding-3-small"
                )
                embeddings.extend([np.array(item.embedding) for item in response.data])
                
                print(f"📦 進度: 處理完畢 {min(i + BATCH_SIZE, total)} / {total} ({(min(i + BATCH_SIZE, total)/total)*100:.1f}%)")
                
                # 暫停 1.5 秒，避免每分鐘 Token 數超標被 OpenAI 暫時封鎖
                await asyncio.sleep(1.5) 
                break # 成功就跳出 retry 迴圈
                
            except Exception as e:
                print(f"⚠️ 發生錯誤 (等待 10 秒後重試...): {e}")
                retry_count += 1
                await asyncio.sleep(10)
                
        if retry_count == 5:
            print("❌ 重試次數過多，建置中斷！建議稍後再試。")
            return

    # 全部完成後存檔
    if len(embeddings) == total:
        print("💾 正在將龐大的向量資料寫入實體檔案...")
        with open(CACHE_FILE, "wb") as f:
            pickle.dump({"chunks": chunks, "embeddings": embeddings}, f)
        print("🎉 恭喜！巨量知識庫向量化完整結束，已儲存至 knowledge_cache.pkl！")

if __name__ == "__main__":
    asyncio.run(build_db())