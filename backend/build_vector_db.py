import os
import pickle
import asyncio
import numpy as np
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()
client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))

if os.path.exists("/knowledge"):
    print("🐳 偵測到 Docker 環境！")
    KNOWLEDGE_DIR = "/knowledge"
    BASE_DIR = "/app"
else:
    print("💻 偵測到本機開發環境！")
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    KNOWLEDGE_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "knowledge"))

# 快取檔一律存在 backend (也就是 /app) 底下
CACHE_FILE = os.path.join(BASE_DIR, "knowledge_cache.pkl")

async def build_local_db():
    print("========================================")
    print("🚀 啟動 AI 助教地端大腦建置工具")
    print(f"📍 腳本位置: {BASE_DIR}")
    print(f"📂 教材目錄: {KNOWLEDGE_DIR}")
    print("========================================")
    
    chunks_data = [] 
    
    if os.path.exists(KNOWLEDGE_DIR):
        for root, dirs, files in os.walk(KNOWLEDGE_DIR):
            for file in files:
                if file.endswith(".md"):
                    file_path = os.path.join(root, file)
                    
                    # 🌟 核心邏輯：區分「連結」還是「教材」
                    # 如果路徑包含 'links'，標記為 link，其餘為 tutor
                    chunk_type = "link" if "links" in root else "tutor"
                    
                    with open(file_path, 'r', encoding='utf-8') as f:
                        content = f.read()
                        
                        # 建議以 ## 切分，確保標題被保留
                        raw_chunks = content.split("## ")
                        for c in raw_chunks:
                            if c.strip() and not c.startswith("# "):
                                full_text = "## " + c.strip()
                                title = c.strip().split('\n')[0].strip()
                                
                                chunks_data.append({
                                    "source": file,
                                    "type": chunk_type, 
                                    "title": title,
                                    "content": full_text
                                })
                                
    total = len(chunks_data)
    if total == 0:
        print(f"⚠️ 警告：在 {KNOWLEDGE_DIR} 中沒看到 .md 檔，請確認資料夾位置是否正確！")
        return

    print(f"✅ 讀取成功！即將處理 {total} 個段落...")
    
    try:
        text_inputs = [item["content"] for item in chunks_data]
        response = await client.embeddings.create(input=text_inputs, model="text-embedding-3-small")
        embeddings = [np.array(item.embedding, dtype=np.float16) for item in response.data]
        
        with open(CACHE_FILE, "wb") as f:
            pickle.dump({"chunks": chunks_data, "embeddings": embeddings}, f)
            
        print(f"🎉 大腦升級完成！存檔於：{CACHE_FILE}")
        
    except Exception as e:
        print(f"❌ 發生錯誤：{e}")

if __name__ == "__main__":
    asyncio.run(build_local_db())