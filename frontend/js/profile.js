document.addEventListener("DOMContentLoaded", () => {
    const objectsContainer = document.getElementById('objects');
    
    if (!objectsContainer) {
        console.error("找不到物件容器元素！");
        return;
    }

    // =========================================
    // 呼叫 API 取得資料庫個人資訊
    // =========================================
    async function fetchUserProfile() {
        try {
            // 🌟 參考 level_under.js，將路徑改為 http://localhost:5000 開頭
            const response = await fetch('http://localhost:5000/api/user/profile', {
                method: 'GET',
                // 🔑 關鍵修正：必須包含此行，瀏覽器才會發送 Cookie
                credentials: 'include' 
            });
            if (!response.ok) throw new Error('API 連線失敗');
            
            const data = await response.json();
            
            // 🌟 這裡加上 'zh-TW' 參數，確保輸出的格式是整齊的 YYYY/MM/DD
            const joinDate = data.created ? new Date(data.created).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '未知';
            
            // 更新畫面上的元素，並對數字加上千位數逗號 (toLocaleString)
            document.getElementById('profile-username').innerText = data.username || '無名英雄';
            
            // 🌟 將這裡原本的 ${data.created} 替換成 ${joinDate}
            document.getElementById('profile-created').innerText = `帳號創建時間：${joinDate}`;
            
            document.getElementById('profile-petals').innerText = (data.total_petals || 0).toLocaleString();
            document.getElementById('profile-fertilizer').innerText = (data.fertilizer || 0).toLocaleString();
            
        } catch (error) {
            console.error('無法連接 API 取得個人資訊', error);
            // 如果斷線或發生錯誤，顯示預設值
            document.getElementById('profile-username').innerText = '讀取失敗';
            document.getElementById('profile-created').innerText = '帳號創建時間：未知';
            document.getElementById('profile-petals').innerText = '0';
            document.getElementById('profile-fertilizer').innerText = '0';
        }
    }

    // 網頁載入時立刻呼叫
    fetchUserProfile();

    // =========================================
    // 背景魔法光點特效
    // =========================================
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
});