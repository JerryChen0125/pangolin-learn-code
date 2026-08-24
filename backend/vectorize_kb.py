# backend/vectorize_kb.py (遞迴掃描版 + 批次寫入優化 + 正確 Metadata 抓取)
import os
import re
import chromadb
from chromadb.utils import embedding_functions
from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter
 
VDB_PATH = "/app/pangolin_vdb"
KNOWLEDGE_PATH = "/knowledge"
 
# 每次呼叫 collection.add() 塞入的 chunk 數。
ADD_BATCH_SIZE = 128
 
import torch
 
# 明確指定 device，確保 GPU 能被用到
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f"🖥️ Embedding 使用裝置: {device}")
 
client = chromadb.PersistentClient(path=VDB_PATH)
emb_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
    model_name="paraphrase-multilingual-MiniLM-L12-v2",
    device=device
)
 
COLLECTION_NAME = "c_teaching_material"
collection = None
 
 
def flush_batch(documents, metadatas, ids):
    """把累積的 chunk 一次送進 collection.add()，讓 embedding function 走內部批次運算。"""
    if not documents:
        return
    collection.add(documents=documents, metadatas=metadatas, ids=ids)
    documents.clear()
    metadatas.clear()
    ids.clear()
 
 
def run_vectorization():
    print("🧐 開始深度掃描教材資料夾...")
 
    global collection
 
    try:
        client.delete_collection(name=COLLECTION_NAME)
        print("🧹 已清除舊的向量資料庫集合")
    except Exception:
        print("ℹ️ 尚無舊的 collection，略過清理（第一次執行）")
 
    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        embedding_function=emb_fn
    )
 
    # 第一階段：保留 Markdown 標題階層的脈絡
    markdown_splitter = MarkdownHeaderTextSplitter(headers_to_split_on=[
        ("#", "Header 1"), ("##", "Header 2"), ("###", "Header 3")
    ])
 
    # 第二階段：二次切分，確保長段落被切開，並設定 overlap 保持語意連貫
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=400,
        chunk_overlap=80,
        separators=["\n\n", "\n", " ", ""]
    )
 
    doc_count = 0
    chunk_count = 0
 
    # 批次緩衝區
    buf_documents, buf_metadatas, buf_ids = [], [], []
 
    for root, dirs, files in os.walk(KNOWLEDGE_PATH):
        for filename in files:
            if not filename.lower().endswith(".md"):
                continue
 
            file_path = os.path.join(root, filename)
            rel_path = os.path.relpath(file_path, KNOWLEDGE_PATH)
 
            with open(file_path, "r", encoding="utf-8") as f:
                content = f.read()
 
            # 🌟 修正 1：升級版 Regex，無視大小寫並完美處理雙引號
            url_match = re.search(r"(?i)source:\s*\"?(https?://[^\s\"]+)\"?", content)
            external_url = url_match.group(1) if url_match else ""

            # 🌟 修正 2：抓取 source_tag (針對 microsoft / llvm 等參考資料)
            tag_match = re.search(r"(?i)source_tag:\s*\"?([^\s\"]+)\"?", content)
            source_tag = tag_match.group(1) if tag_match else ""

            # 🌟 修正 3：確保 reference 資料夾能被正確標記
            if "tutor" in root:
                doc_type = "tutor"
            elif "reference" in root:
                doc_type = "reference"
            else:
                doc_type = "textbook"
 
            # 執行兩階段切塊
            md_header_splits = markdown_splitter.split_text(content)
            chunks = text_splitter.split_documents(md_header_splits)
 
            for i, chunk in enumerate(chunks):
                headers_metadata = dict(chunk.metadata)
                headers_metadata.update({
                    "source": rel_path,
                    "external_url": external_url,   # 這裡會有真正的網址
                    "doc_type": doc_type,           # 這裡會正確標記 reference
                    "source_tag": source_tag
                })
 
                buf_documents.append(chunk.page_content)
                buf_metadatas.append(headers_metadata)
                buf_ids.append(f"{rel_path}_{i}")
                chunk_count += 1
 
                if len(buf_documents) >= ADD_BATCH_SIZE:
                    flush_batch(buf_documents, buf_metadatas, buf_ids)
 
            doc_count += 1
            print(f"✅ 已處理: {rel_path} ({len(chunks)} chunks, 類型: {doc_type})")
 
    # 收尾：把最後不足一個 batch 的部分也寫入
    flush_batch(buf_documents, buf_metadatas, buf_ids)
 
    print(f"\n🎉 向量化大功告成！總計掃描了 {doc_count} 個檔案，寫入 {chunk_count} 個 chunk。")
 
 
if __name__ == "__main__":
    run_vectorization()