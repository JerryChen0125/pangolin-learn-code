// 🌟 檢查登入狀態：相容 localStorage 與 sessionStorage
if (!localStorage.getItem("user_id") && !sessionStorage.getItem("userData")) {
    alert("您尚未登入或登入已過期，請先登入！");
    window.location.replace("login.html");
}

document.addEventListener('DOMContentLoaded', () => {
    console.log("🌸 最新版 leaderboard.js 讀取成功！準備初始化...");
    fetchLeaderboardData();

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

        // 保持卡片內容不變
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