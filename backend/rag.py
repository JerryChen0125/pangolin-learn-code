# backend/rag.py
import os
import chromadb
from chromadb.utils import embedding_functions
import torch
from sentence_transformers import CrossEncoder
import asyncio
import time

VDB_PATH = "/app/pangolin_vdb"

#  延遲載入 (Lazy Loading)：一開始先設為 None
client = None
emb_fn = None
reranker = None
collection = None

# 判斷硬體是否支援 CUDA
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f" Reranker 使用裝置: {device}")

async def init_knowledge_base():
    """
     給 main.py 啟動時使用的初始化函式 
    """
    global client, emb_fn, reranker, collection
    
    print("⏳ 正在背景載入 AI 模型與知識庫 (這需要一點時間，但不會卡住伺服器)...")
    
    def load_heavy_models_and_db():
        global client, emb_fn, reranker, collection
        
        print("[1/4] 正在連接 ChromaDB 向量資料庫...")
        client = chromadb.PersistentClient(path=VDB_PATH)
        print("[2/4] 正在載入 Embedding 模型 (MiniLM)...")
        emb_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
            model_name="paraphrase-multilingual-MiniLM-L12-v2"
        )
        
        print("[3/4] 正在載入 Cross-Encoder 重排模型 (將佔用部分 GPU 資源)...")
        reranker = CrossEncoder('BAAI/bge-reranker-base', device=device)
        
        print("[4/4] 正在掛載教材集合並計算總數...")
        collection = client.get_collection(
            name="c_teaching_material", 
            embedding_function=emb_fn
        )
        return collection.count()

    try:
        total_chunks = await asyncio.to_thread(load_heavy_models_and_db)
        print(f"✅ RAG 系統初始化成功！目前教材片段總數: {total_chunks}")
    except Exception as e:
        print(f"❌ 找不到向量資料庫，請確認是否已執行向量化腳本: {e}")
        collection = None

# 🌟 修改：新增 feature_name 參數
async def get_links_for_dashboard(query_text: str, n_results: int = 3, n_recall: int = 15, feature_name: str = "未知功能"): 
    global collection
    if collection is None: return []

    t0 = time.time()
    try:
        def get_safe_count():
            existing_items = collection.get(where={"doc_type": "textbook"}, include=[])
            return len(existing_items['ids'])
            
        total_textbooks = await asyncio.to_thread(get_safe_count)
        
        if total_textbooks == 0:
            return []
            
        safe_recall = min(n_recall, total_textbooks)
        t1 = time.time()

        def fetch_db():
            return collection.query(
                query_texts=[query_text], 
                n_results=safe_recall, 
                where={"doc_type": "textbook"} 
            )
        results = await asyncio.to_thread(fetch_db)
        t2 = time.time()
        
        if not results['documents'] or not results['documents'][0]:
            return []

        retrieved_docs = results['documents'][0]
        retrieved_metadatas = results['metadatas'][0]

        pairs = [[query_text, doc] for doc in retrieved_docs]
        t3 = time.time()
        
        def run_reranker():
            return reranker.predict(pairs)
        scores = await asyncio.to_thread(run_reranker)
        t4 = time.time()

        scored_results = sorted(zip(scores, retrieved_docs, retrieved_metadatas), key=lambda x: x[0], reverse=True)
        
        formatted_links = []
        seen_urls = set()

        for score, doc, metadata in scored_results:
            url = metadata.get("external_url", "")
            source_file = metadata.get("source", "")
            
            if url and url not in seen_urls:
                formatted_links.append({
                    "title": source_file.split('/')[-1].replace(".md", ""),
                    "url": url,
                    "summary": doc[:100].replace("\n", " ") + "...",
                    "relevance_score": float(score)
                })
                seen_urls.add(url)
            
            if len(formatted_links) >= n_results:
                break
        
        t5 = time.time()
        
        # 🌟 修改：在印出的字串最前方加上功能名稱
        print(f"[{feature_name}] 前置:{t1-t0:.4f}s | ChromaDB核心:{t2-t1:.4f}s | 解析:{t3-t2:.4f}s | Reranker:{t4-t3:.4f}s | 封裝:{t5-t4:.4f}s | 總計:{t5-t0:.4f}s")
        return formatted_links
    except Exception as e:
        print(f"❌ [{feature_name}] 推薦連結檢索失敗: {e}")
        return []

# 🌟 修改：新增 feature_name 參數
async def get_context_for_tutor(query_text: str, n_results: int = 5, n_recall: int = 15, feature_name: str = "未知功能"):
    global collection
    if collection is None: return ""
    
    t0 = time.time()
    try:
        t1 = time.time()
        
        def fetch_db():
            return collection.query(
                query_texts=[query_text], 
                n_results=n_recall,
                where={"doc_type": {"$in": ["tutor", "reference"]}}
            )
        results = await asyncio.to_thread(fetch_db)
        t2 = time.time()
        
        if not results['documents'] or not results['documents'][0]:
            return ""

        retrieved_docs = results['documents'][0]
        pairs = [[query_text, doc] for doc in retrieved_docs]
        t3 = time.time()
        
        def run_reranker():
            return reranker.predict(pairs)
        scores = await asyncio.to_thread(run_reranker)
        t4 = time.time()

        scored_docs = sorted(zip(scores, retrieved_docs), key=lambda x: x[0], reverse=True)
        top_docs = [doc for _, doc in scored_docs[:n_results]]
        t5 = time.time()

        # 🌟 修改：在印出的字串最前方加上功能名稱
        print(f"[{feature_name}] 前置:{t1-t0:.4f}s | ChromaDB核心:{t2-t1:.4f}s | 解析:{t3-t2:.4f}s | Reranker:{t4-t3:.4f}s | 封裝:{t5-t4:.4f}s | 總計:{t5-t0:.4f}s")

        return "\n\n".join(top_docs)
    except Exception as e:
        print(f"❌ [{feature_name}] AI 助教背景知識檢索失敗: {e}")
        return ""