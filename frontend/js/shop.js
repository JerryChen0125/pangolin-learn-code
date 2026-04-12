// 🌟 檢查登入狀態：相容 localStorage 與 sessionStorage
if (!localStorage.getItem("user_id") && !sessionStorage.getItem("userData")) {
    alert("您尚未登入或登入已過期，請先登入！");
    window.location.replace("login.html");
}

let currentPoints = 0; 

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

    // =========================================
    // 背景魔法光點特效
    // =========================================
    const objectsContainer = document.getElementById('objects');
    if (objectsContainer) {
        setInterval(() => {
            if(Math.random() > 0.6) {
                const particle = document.createElement('div');
                particle.classList.add('magic-particle');
                
                // 隨機在地面附近產生 (參考 CSS 中地面高度約 25vh)
                particle.style.left = Math.random() * window.innerWidth + 'px';
                particle.style.bottom = (Math.random() * 20 + 5) + 'vh'; 
                
                // 隨機大小與光源效果
                const size = (3 + Math.random() * 4);
                particle.style.width = size + 'px';
                particle.style.height = size + 'px';
                particle.style.boxShadow = `0 0 ${Math.random()*5+2}px rgba(255, 235, 59, 0.8)`;
                
                // 隨機微調光點顏色 (黃色系)
                particle.style.background = `rgba(255, ${200 + Math.random()*55}, ${50 + Math.random()*100}, 0.9)`;
                
                objectsContainer.appendChild(particle);
                
                // 2秒後移除
                setTimeout(() => particle.remove(), 2000);
            }
        }, 400); 
    }
});

async function fetchUserPetals() {
    try {
        // 🌟 改為相對路徑，避免跨域連線失敗
        const response = await fetch('/api/user/petals', { credentials: 'include' });
        if (!response.ok) throw new Error('API 連線失敗');
        const data = await response.json();
        
        console.log("✅ 成功從資料庫讀取花瓣數:", data.own_petals); // 檢查連線狀態用
        currentPoints = data.own_petals;
        document.getElementById('current-points').innerText = currentPoints;
    } catch (error) {
        console.log('⚠️ 無法連接 API 取得花瓣數，進入備用資料區塊。錯誤原因:', error);
        
        // 👇 發生錯誤時，預設花瓣數應為 0
        currentPoints = 0;
        document.getElementById('current-points').innerText = currentPoints;
    }
}

async function fetchShopItems() {
    try {
        // 🌟 改為相對路徑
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

async function handlePurchase() {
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
        try {
            // 🌟 改為相對路徑
            const response = await fetch('/api/shop/purchase', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ total_cost: totalCost, items: purchaseData })
            });
            
            const data = await response.json();
            
            if (response.ok && data.success) {
                currentPoints = data.new_petals;
                document.getElementById('current-points').innerText = currentPoints;
                alert(`購買成功！總共花費 ${totalCost} 櫻花積分`);
                rows.forEach(row => row.querySelector('.qty-input').value = 0);
            } else {
                alert(data.detail || "購買失敗，請稍後再試。");
            }
        } catch (error) {
            console.error('購買 API 錯誤:', error);
            alert("連線到伺服器失敗，無法完成購買。");
        }
    } else {
        alert(`櫻花積分不足！你需要 ${totalCost} 積分，目前只有 ${currentPoints} 積分。`);
    }
}