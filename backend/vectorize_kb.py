# backend/vectorize_kb.py (遞迴掃描版)
import os
import re
import chromadb
from chromadb.utils import embedding_functions
from langchain_text_splitters import MarkdownHeaderTextSplitter

VDB_PATH = "/app/pangolin_vdb"
KNOWLEDGE_PATH = "/knowledge"

client = chromadb.PersistentClient(path=VDB_PATH)
emb_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name="paraphrase-multilingual-MiniLM-L12-v2"
)

collection = client.get_or_create_collection(
    name="c_teaching_material",
    embedding_function=emb_fn
)

def run_vectorization():
    print(f"🧐 開始深度掃描教材資料夾: {KNOWLEDGE_PATH}...")
    
    existing_ids = collection.get()['ids']
    if existing_ids:
        collection.delete(ids=existing_ids)
        print("🧹 已清理舊的向量紀錄")

    splitter = MarkdownHeaderTextSplitter(headers_to_split_on=[
        ("#", "Header 1"), ("##", "Header 2"), ("###", "Header 3")
    ])

    doc_count = 0
    # 🌟 使用 os.walk 進行遞迴搜尋
    for root, dirs, files in os.walk(KNOWLEDGE_PATH):
        for filename in files:
            if filename.lower().endswith(".md"):
                file_path = os.path.join(root, filename)
                rel_path = os.path.relpath(file_path, KNOWLEDGE_PATH)
                
                with open(file_path, "r", encoding="utf-8") as f:
                    content = f.read()
                    
                    # 🌟 關鍵：提取 Markdown 內的 Source 網址
                    # 匹配格式如 Source: https://openhome.cc/...
                    url_match = re.search(r"Source:\s*(https?://[^\s]+)", content)
                    external_url = url_match.group(1) if url_match else ""
                    
                    # 分類：tutor (AI教學用), textbook (外部連結用)
                    doc_type = "tutor" if "tutor" in root else "textbook"

                    chunks = splitter.split_text(content)
                    for i, chunk in enumerate(chunks):
                        collection.add(
                            documents=[chunk.page_content],
                            metadatas=[{
                                "source": rel_path,
                                "external_url": external_url, # 🌟 存入外部網址
                                "doc_type": doc_type
                            }],
                            ids=[f"{rel_path}_{i}"]
                        )
                print(f"✅ 已處理: {rel_path} (網址: {external_url if external_url else '無'})")

    print(f"\n🎉 向量化大功告成！總計掃描了 {doc_count} 個檔案。")
    print(f"📊 目前資料庫總片段數: {collection.count()}")

if __name__ == "__main__":
    run_vectorization()