# backend/rag.py
import os
import chromadb
from chromadb.utils import embedding_functions

# 🌟 設定持久化路徑
VDB_PATH = "/app/pangolin_vdb"

# 1. 初始化 ChromaDB 客戶端
client = chromadb.PersistentClient(path=VDB_PATH)

# 2. 設定 Embedding 模型 (與向量化時一致)
emb_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name="paraphrase-multilingual-MiniLM-L12-v2"
)

# 全域 Collection 變數
collection = None

async def init_knowledge_base():
    """
    🌟 給 main.py 啟動時使用的初始化函式 
    """
    global collection
    try:
        collection = client.get_collection(
            name="c_teaching_material", 
            embedding_function=emb_fn
        )
        print(f"✅ RAG 系統初始化成功！目前教材片段總數: {collection.count()}")
    except Exception as e:
        print(f"❌ 找不到向量資料庫，請確認是否已執行向量化腳本: {e}")
        collection = None

async def get_links_for_dashboard(query_text: str, n_results: int = 3):
    """
    儀表板推薦：只回傳有外部網站連結的教材
    """
    global collection
    if collection is None: return []

    # 針對 C 語言語法錯誤強化搜尋關鍵字
    enhanced_query = f"{query_text} C語言 語法教學 範例"
    
    try:
        results = collection.query(
            query_texts=[enhanced_query], 
            n_results=10, # 🌟 找多一點來篩選，確保能跳過沒有網址的片段
            where={"doc_type": "textbook"} 
        )
        
        formatted_links = []
        seen_urls = set() # 避免重複推薦同一個網址

        if results['documents']:
            for i in range(len(results['documents'][0])):
                metadata = results['metadatas'][0][i]
                url = metadata.get("external_url", "")
                source_file = metadata.get("source", "")
                
                # 🌟 只有當檔案內有外部網址時才推薦
                if url and url not in seen_urls:
                    formatted_links.append({
                        "title": source_file.split('/')[-1].replace(".md", ""),
                        "url": url, # 🌟 直接回傳外部網站網址
                        "summary": results['documents'][0][i][:100].replace("\n", " ") + "..."
                    })
                    seen_urls.add(url)
                
                if len(formatted_links) >= n_results:
                    break
                    
        return formatted_links
    except Exception as e:
        print(f"❌ 推薦連結檢索失敗: {e}")
        return []

async def get_context_for_tutor(query_text: str, n_results: int = 5):
    """
    AI 助教對話：依然使用 tutor 資料夾內的簡化教材作為背景知識
    """
    global collection
    if collection is None: return ""
    try:
        results = collection.query(
            query_texts=[query_text], 
            n_results=n_results,
            where={"doc_type": "tutor"} 
        )
        if results['documents']:
            return "\n\n".join(results['documents'][0])
        return ""
    except:
        return ""