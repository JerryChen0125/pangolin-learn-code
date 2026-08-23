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
    
    # 🌟 將所有耗時的阻塞 (Blocking) 操作包裝在一般函式中
    def load_heavy_models_and_db():
        global client, emb_fn, reranker, collection
        
        # 1. 載入 ChromaDB 與 Embedding 模型
        print("[1/4] 正在連接 ChromaDB 向量資料庫...")
        client = chromadb.PersistentClient(path=VDB_PATH)
        print("[2/4] 正在載入 Embedding 模型 (MiniLM)...")
        emb_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
            model_name="paraphrase-multilingual-MiniLM-L12-v2"
        )
        
        # 2.  載入繁中與程式語意優化的 Cross-Encoder 模型並利用 GPU 加速
        print("[3/4] 正在載入 Cross-Encoder 重排模型 (將佔用部分 GPU 資源)...")
        reranker = CrossEncoder('BAAI/bge-reranker-base', device=device)
        
        # 3. 取得集合
        print("[4/4] 正在掛載教材集合並計算總數...")
        collection = client.get_collection(
            name="c_teaching_material", 
            embedding_function=emb_fn
        )
        return collection.count()

    try:
        # 🌟 把它丟進 asyncio.to_thread，才不會卡住整個非同步框架
        total_chunks = await asyncio.to_thread(load_heavy_models_and_db)
        print(f"✅ RAG 系統初始化成功！目前教材片段總數: {total_chunks}")
    except Exception as e:
        print(f"❌ 找不到向量資料庫，請確認是否已執行向量化腳本: {e}")
        collection = None

async def get_links_for_dashboard(query_text: str, n_results: int = 3, n_recall: int = 15): #從資料庫撈出15塊教材做Cross-Encoder 推論
    global collection
    if collection is None: return []

    try:
        #  1. 先安全地計算目前 textbook 有多少個片段
        def get_safe_count():
            # include=[] 代表只抓 ID 不抓龐大的內文與向量，速度極快
            existing_items = collection.get(where={"doc_type": "textbook"}, include=[])
            return len(existing_items['ids'])
            
        total_textbooks = await asyncio.to_thread(get_safe_count)
        
        # 如果根本沒有 textbook 教材，直接回傳空陣列
        if total_textbooks == 0:
            return []
            
        #  2. 自動限縮 n_recall，確保不會超過實際擁有的數量
        safe_recall = min(n_recall, total_textbooks)

        # 3. 使用安全的數量進行 ChromaDB 檢索
        def fetch_db():
            return collection.query(
                query_texts=[query_text], 
                n_results=safe_recall, 
                where={"doc_type": "textbook"} 
            )
        results = await asyncio.to_thread(fetch_db)
        
        if not results['documents'] or not results['documents'][0]:
            return []

        retrieved_docs = results['documents'][0]
        retrieved_metadatas = results['metadatas'][0]

        pairs = [[query_text, doc] for doc in retrieved_docs]
        
        def run_reranker():
            return reranker.predict(pairs)
        scores = await asyncio.to_thread(run_reranker)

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
                
        return formatted_links
    except Exception as e:
        print(f"❌ 推薦連結檢索失敗: {e}")
        return []

async def get_context_for_tutor(query_text: str, n_results: int = 5, n_recall: int = 15):
    global collection
    if collection is None: return ""
    try:
        print(f"\n 開始處理提問：{query_text[:20]}...")
        
        # 測試點 1：ChromaDB 檢索
        t1 = time.time()
        def fetch_db():
            return collection.query(
                query_texts=[query_text], 
                n_results=n_recall,
                where={"doc_type": {"$in": ["tutor", "reference"]}}
            )
        results = await asyncio.to_thread(fetch_db)
        t2 = time.time()
        print(f"[1/2] ChromaDB 初篩耗時: {t2 - t1:.2f} 秒")
        
        if not results['documents'] or not results['documents'][0]:
            return ""

        retrieved_docs = results['documents'][0]
        pairs = [[query_text, doc] for doc in retrieved_docs]
        
        # 測試點 2：Cross-Encoder 重排
        t3 = time.time()
        def run_reranker():
            return reranker.predict(pairs)
        scores = await asyncio.to_thread(run_reranker)
        t4 = time.time()
        print(f"[2/2] GPU Reranker 重排耗時: {t4 - t3:.2f} 秒")

        scored_docs = sorted(zip(scores, retrieved_docs), key=lambda x: x[0], reverse=True)
        top_docs = [doc for _, doc in scored_docs[:n_results]]

        return "\n\n".join(top_docs)
    except Exception as e:
        print(f"❌ AI 助教背景知識檢索失敗: {e}")
        return ""