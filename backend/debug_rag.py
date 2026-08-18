# backend/debug_rag.py
import asyncio
import chromadb
from rag import get_links_for_dashboard, init_knowledge_base

async def test():
    print("啟動 X 光檢測...")
    await init_knowledge_base()
    
    print("\n--- 🔬 測試 1: 檢查資料庫實際 Metadata ---")
    client = chromadb.PersistentClient(path="/app/pangolin_vdb")
    col = client.get_collection("c_teaching_material")
    all_data = col.get()
    
    print(f"總片段數: {len(all_data['ids'])}")
    
    # 算一下到底有幾筆被標記為 textbook 或 reference
    ref_docs = [m for m in all_data['metadatas'] if m.get('doc_type') in ['reference', 'textbook']]
    print(f"被判定為教材/參考文獻的片段數: {len(ref_docs)}")
    
    if len(ref_docs) > 0:
        # 印出第一筆看看有沒有成功抓到 URL
        print("\n📝 抽查第一筆教材的 Metadata:")
        print(ref_docs[0])
    else:
        print("\n❌ 警告：資料庫裡面沒有任何 textbook 或 reference 標籤的資料！")
        
    print("\n--- 🔬 測試 2: 執行 RAG 實際檢索 ---")
    # 模擬前端傳進來的搜尋
    test_query = "指標 記憶體 語法 C語言"
    print(f"🔍 測試搜尋關鍵字: {test_query}")
    
    try:
        links = await get_links_for_dashboard(test_query)
        print(f"\n✅ 最終推薦結果 (共 {len(links)} 筆):")
        for link in links:
            print(f"- {link['title']} (URL: {link['url']}) [分數: {link.get('relevance_score')}]")
    except Exception as e:
        print(f"\n❌ 檢索過程發生錯誤: {e}")

if __name__ == "__main__":
    asyncio.run(test())