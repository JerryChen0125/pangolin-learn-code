document.addEventListener('DOMContentLoaded', () => {
    fetchShopItems();
    fetchUserPoints();
});

// 取得商店道具列表
async function fetchShopItems() {
    try {
        // 呼叫你在 routes.py 定義好的路由
        const response = await fetch('/api/shop');
        
        if (!response.ok) {
            throw new Error('網路回應異常');
        }
        
        const data = await response.json();
        renderShopItems(data.items);
    } catch (error) {
        console.error('獲取商店資訊失敗:', error);
        const list = document.getElementById('shop-items-list');
        list.innerHTML = '<li style="color: red;">無法載入商品，請確認後端伺服器是否運行中。</li>';
    }
}

// 渲染商品到畫面上
function renderShopItems(items) {
    const list = document.getElementById('shop-items-list');
    list.innerHTML = ''; // 清空預設內容

    items.forEach(item => {
        const li = document.createElement('li');
        li.className = 'item-row';

        // 根據商品名稱給予對應的 Emoji (對應草圖的蘋果)
        let iconHtml = '🍎'; 

        li.innerHTML = `
            <div class="item-icon">${iconHtml}</div>
            <div class="item-name">${item.name}</div>
            <div class="item-price">${item.price}</div>
        `;
        
        list.appendChild(li);
    });
}

// 取得使用者目前的積分 (目前 routes.py 中尚未有取得自身資料的 API，暫時寫死或預留)
async function fetchUserPoints() {
    // 未來你可以新增一個 /api/user/profile 的路由來拿自己的 own_petals
    // 目前我們先模擬使用者擁有 1200 分
    const mockUserPoints = 1200; 
    
    document.getElementById('current-points').innerText = mockUserPoints;
}