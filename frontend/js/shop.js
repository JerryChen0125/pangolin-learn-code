let currentPoints = 0; 

createSakuraPetals();

document.addEventListener('DOMContentLoaded', () => {
    console.log("🌸 最新版 js 讀取成功！準備初始化...");

    fetchUserPetals().then(() => {
        fetchShopItems();
    });
    
    const buyBtn = document.getElementById('buy-btn');
    if(buyBtn) buyBtn.addEventListener('click', handlePurchase);

    setupCategorySwitching(); // 啟動選單切換
    
    // 🌟 側邊欄切換的邏輯 
    function setupCategorySwitching() {
        const categories = document.querySelectorAll('.category-item');
        const listHeader = document.querySelector('.list-header');
        const buyContainer = document.querySelector('.buy-action-container');
        const itemsList = document.getElementById('shop-items-list');

        if (!listHeader || !buyContainer || !itemsList) return;

        categories.forEach(category => {
            category.addEventListener('click', () => {
                categories.forEach(c => c.classList.remove('active'));
                category.classList.add('active');

                const catName = category.dataset.category;
                
                if (catName === 'decoration') {
                    listHeader.style.display = 'none';
                    buyContainer.style.display = 'none';
                    
                    itemsList.innerHTML = `
                        <div style="display: flex; justify-content: center; align-items: center; height: 100%; min-height: 380px; font-size: 42px; font-weight: bold; color: #ff8fa3; letter-spacing: 10px; text-shadow: 2px 2px 10px rgba(255, 183, 197, 0.5);">
                            暫無販售
                        </div>
                    `;
                } else if (catName === 'fertilizer') {
                    listHeader.style.display = 'grid';
                    buyContainer.style.display = 'flex';
                    
                    itemsList.innerHTML = '<div style="text-align:center; padding: 20px; color:#999;">載入中...</div>';
                    fetchShopItems();
                }
            });
        });
    }
});

async function fetchUserPetals() {
    try {
        const response = await fetch('/api/user/petals');
        if (!response.ok) throw new Error('API 連線失敗');
        const data = await response.json();
        
        console.log("✅ 成功從資料庫讀取花瓣數:", data.own_petals); // 檢查連線狀態用
        currentPoints = data.own_petals;
        document.getElementById('current-points').innerText = currentPoints;
    } catch (error) {
        console.log('⚠️ 無法連接 API 取得花瓣數，進入備用資料區塊。錯誤原因:', error);
        
        // 👇 將備用資料改成與 db.sql 中 user_id = 1 (student1) 完全一致的 60 花瓣
        currentPoints = 60;
        document.getElementById('current-points').innerText = currentPoints;
    }
}

async function fetchShopItems() {
    try {
        const response = await fetch('/api/shop');
        if (!response.ok) throw new Error('API 連線失敗');
        const data = await response.json();
        renderShopItems(data.items);
    } catch (error) {
        console.log('無法連接 API，啟用測試資料');
        // 👇 將這裡的備用資料改成跟資料庫 db.sql 設定完全一致的 10 花瓣與說明文字
        renderShopItems([
            { id: 1, name: '普通肥料', desc: '單價為10花瓣，可以增加培育值。', price: 10, icon: '🍃', iconClass: 'icon-green' }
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

    setupQuantityButtons();
}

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
        // 👇 改成櫻花積分
        alert(`購買成功！總共花費 ${totalCost} 櫻花積分`);
        
        rows.forEach(row => row.querySelector('.qty-input').value = 0);
    } else {
        alert(`櫻花積分不足！你需要 ${totalCost} 積分，目前只有 ${currentPoints} 積分。`);
    }
}

function createSakuraPetals() {
    const container = document.getElementById('sakura-container');
    if (!container) return;

    for (let i = 0; i < 35; i++) {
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