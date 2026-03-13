document.addEventListener('DOMContentLoaded', () => {
    console.log("🌸 最新版 leaderboard.js 讀取成功！準備初始化...");
    createSakuraPetals(); // 啟動櫻花背景特效
    fetchLeaderboardData();
});

async function fetchLeaderboardData() {
    try {
        // 呼叫 Flask 後端的 API (路由絕對不變)
        const response = await fetch('/api/leaderboard?limit=50');
        
        if (!response.ok) {
            throw new Error('網路回應異常');
        }
        
        const data = await response.json();
        console.log("✅ 成功從資料庫讀取排行榜:", data.rankings); // 檢查連線狀態用
        renderLeaderboard(data.rankings);
    } catch (error) {
        console.log('⚠️ 無法連接 API，進入備用資料區塊。錯誤原因:', error);
        
        // 👇 將備用資料改成與 db.sql 完全一致的 total_petals 測試資料
        renderLeaderboard([
            { rank: 1, username: 'student3', score: 110 },
            { rank: 2, username: 'student2', score: 80 },
            { rank: 3, username: 'student1', score: 60 }
        ]);
    }
}

function renderLeaderboard(rankings) {
    const list = document.getElementById('ranking-list');
    list.innerHTML = ''; // 清空預設內容

    rankings.forEach(user => {
        const card = document.createElement('div');
        card.className = 'rank-card'; 

        // 判斷前三名給予專屬樣式與皇冠
        let rankClass = '';
        let crownHtml = '';
        if (user.rank === 1) { 
            rankClass = 'rank-1'; 
            crownHtml = '<span class="crown-icon">👑</span>'; 
        } else if (user.rank === 2) {
            rankClass = 'rank-2';
        } else if (user.rank === 3) {
            rankClass = 'rank-3';
        }

        // 🌟 這裡順便把原本的金幣 🪙 換成櫻花 🌸，完美符合主題
        card.innerHTML = `
            <div class="rank-circle ${rankClass}">
                ${crownHtml}
                ${user.rank}
            </div>
            <div class="username">${user.username}</div>
            <div class="score">
                <span style="font-size:14px; color:#999; margin-right:5px;">🌸</span>${user.score}
            </div>
        `;
        
        list.appendChild(card);
    });
}

// =========================================
// 櫻花飄落特效產生器
// =========================================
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