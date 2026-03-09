let currentPoints = 0; // 預設先給 0

createSakuraPetals();

document.addEventListener('DOMContentLoaded', () => {
    // 1. 網頁載入時，先去呼叫 API 抓取資料庫的花瓣數，抓完再去載入商品
    fetchUserPetals().then(() => {
        fetchShopItems();
    });
    
    const buyBtn = document.getElementById('buy-btn');
    if(buyBtn) buyBtn.addEventListener('click', handlePurchase);
});

// ==========================================
// 2. 新增這段：向後端 API 取得真實的 own_petals
// ==========================================
async function fetchUserPetals() {
    try {
        const response = await fetch('/api/user/petals');
        if (!response.ok) throw new Error('API 連線失敗');
        const data = await response.json();
        
        // 將變數更新為資料庫傳來的真實花瓣數
        currentPoints = data.own_petals;
        
        // 更新畫面上的顯示數字
        document.getElementById('current-points').innerText = currentPoints;
    } catch (error) {
        console.log('無法連接 API 取得花瓣數，使用預設值 1500');
        currentPoints = 1500;
        document.getElementById('current-points').innerText = currentPoints;
    }
}

// ... 下方的 async function fetchShopItems() 及其他程式碼完全不需要動 ...

async function fetchShopItems() {
    try {
        const response = await fetch('/api/shop');
        if (!response.ok) throw new Error('API 連線失敗');
        const data = await response.json();
        renderShopItems(data.items);
    } catch (error) {
        console.log('無法連接 API，啟用手繪稿測試資料');
        // 依照設計圖更新假資料，加入 iconClass 和 desc
        renderShopItems([
            { id: 1, name: '普通肥料', desc: '提供基礎養分', price: 100, icon: '🍃', iconClass: 'icon-green' },
            { id: 2, name: '高級營養液', desc: '加速生長速度', price: 300, icon: '💧', iconClass: 'icon-blue' },
            { id: 3, name: '魔法促花肥', desc: '必定開出稀有花朵', price: 1000, icon: '✨', iconClass: 'icon-yellow' }
        ]);
    }
}

function renderShopItems(items) {
    const list = document.getElementById('shop-items-list');
    if(!list) return;
    list.innerHTML = ''; 

    items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'item-card';
        row.dataset.price = item.price;
        row.dataset.id = item.id;

        const iconToUse = item.icon || '🍃';
        const bgClass = item.iconClass || 'icon-green';
        const description = item.desc || '說明文字';

        row.innerHTML = `
            <div class="item-info">
                <div class="icon-box ${bgClass}">${iconToUse}</div>
                <div class="item-text">
                    <span class="item-name">${item.name}</span>
                    <span class="item-desc">${description}</span>
                </div>
            </div>
            <div class="item-price">${item.price}</div>
            <div class="qty-control">
                <button class="qty-btn minus-btn">-</button>
                <input type="number" class="qty-input" value="0" min="0">
                <button class="qty-btn plus-btn">+</button>
            </div>
        `;
        list.appendChild(row);
    });

    // 綁定 +/- 按鈕事件
    setupQuantityButtons();
}

// 處理 +/- 按鈕點擊邏輯
function setupQuantityButtons() {
    const cards = document.querySelectorAll('.item-card');
    cards.forEach(card => {
        const minusBtn = card.querySelector('.minus-btn');
        const plusBtn = card.querySelector('.plus-btn');
        const input = card.querySelector('.qty-input');

        minusBtn.addEventListener('click', () => {
            let currentValue = parseInt(input.value) || 0;
            if (currentValue > 0) input.value = currentValue - 1;
        });

        plusBtn.addEventListener('click', () => {
            let currentValue = parseInt(input.value) || 0;
            input.value = currentValue + 1;
        });
    });
}

function handlePurchase() {
    const rows = document.querySelectorAll('.item-card');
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

    if (totalCost === 0) return alert("請增加商品數量！");

    if (currentPoints >= totalCost) {
        currentPoints -= totalCost;
        document.getElementById('current-points').innerText = currentPoints;
        alert(`購買成功！總共花費 ${totalCost} 積分`);
        
        // 購買後數量歸零
        rows.forEach(row => row.querySelector('.qty-input').value = 0);
        
        console.log("準備送出給後端的資料:", purchaseData);
    } else {
        alert(`積分不足！你需要 ${totalCost} 積分，目前只有 ${currentPoints} 積分。`);
    }
}

function createSakuraPetals() {
    const container = document.getElementById('sakura-container');
    if (!container) return;

    const petalCount = 35; 

    for (let i = 0; i < petalCount; i++) {
        const petal = document.createElement('div');
        petal.classList.add('petal');

        const size = Math.random() * 8 + 8; 
        const startLeft = Math.random() * 100; 
        const fallDuration = Math.random() * 5 + 6; 
        const swayDuration = Math.random() * 2 + 2; 
        const fallDelay = -(Math.random() * fallDuration); 
        const swayDelay = -(Math.random() * swayDuration); 

        petal.style.width = `${size}px`;
        petal.style.height = `${size}px`;
        petal.style.left = `${startLeft}vw`;
        petal.style.animationDuration = `${fallDuration}s, ${swayDuration}s`;
        petal.style.animationDelay = `${fallDelay}s, ${swayDelay}s`;

        container.appendChild(petal);
    }
}