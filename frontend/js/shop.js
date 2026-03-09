let currentPoints = 0; 

document.addEventListener('DOMContentLoaded', () => {
    fetchShopItems();
    
    const buyBtn = document.getElementById('buy-btn');
    if(buyBtn) buyBtn.addEventListener('click', handlePurchase);
});

async function fetchShopItems() {
    try {
        const response = await fetch('/api/shop');
        if (!response.ok) throw new Error('API 連線失敗');
        const data = await response.json();
        
        // 將 Flask 傳來的資料渲染到畫面上
        renderShopItems(data.items);
    } catch (error) {
        console.log('無法連接 API，啟用手繪稿測試資料');
        // fallback 假資料
        renderShopItems([
            { id: 1, name: '普通肥料', price: 1000, icon: '🍎' }
        ]);
    }
}

function renderShopItems(items) {
    const list = document.getElementById('shop-items-list');
    if(!list) return;
    list.innerHTML = ''; 

    items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'item-row';
        row.dataset.price = item.price;
        row.dataset.id = item.id;

        // 如果後端沒給圖示，預設使用蘋果
        const iconToUse = item.icon || '🍎';

        row.innerHTML = `
            <div class="item-info">
                <span class="item-icon">${iconToUse}</span>
                <span class="item-name">${item.name}</span>
            </div>
            <div class="item-price">${item.price}</div>
            <div class="input-wrapper">
                <input type="number" class="qty-input" value="10" min="0">
            </div>
        `;
        list.appendChild(row);
    });
}

function handlePurchase() {
    const rows = document.querySelectorAll('.item-row');
    let totalCost = 0;
    let purchaseData = []; 

    rows.forEach(row => {
        const price = parseInt(row.dataset.price);
        const qty = parseInt(row.querySelector('.qty-input').value) || 0;
        
        if (qty > 0) {
            totalCost += (price * qty);
            purchaseData.push({ 
                id: row.dataset.id, 
                name: row.querySelector('.item-name').innerText, 
                qty: qty 
            });
        }
    });

    if (totalCost === 0) return alert("請輸入數量！");

    if (currentPoints >= totalCost) {
        currentPoints -= totalCost;
        document.getElementById('current-points').innerText = currentPoints;
        alert(`購買成功！總共花費 ${totalCost} 積分`);
        console.log("準備送出給後端的資料:", purchaseData);
    } else {
        alert(`積分不足！你需要 ${totalCost} 積分。`);
    }
}