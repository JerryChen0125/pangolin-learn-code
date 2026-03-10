document.addEventListener('DOMContentLoaded', () => {
    createSakuraPetals(); // 啟動櫻花背景特效
    fetchLeaderboardData();
});

async function fetchLeaderboardData() {
    try {
        // 呼叫 Flask 後端的 API
        const response = await fetch('/api/leaderboard?limit=50');
        
        if (!response.ok) {
            throw new Error('網路回應異常');
        }
        
        const data = await response.json();
        renderLeaderboard(data.rankings);
    } catch (error) {
        console.error('獲取排行榜失敗，啟用測試資料預覽:', error);
        
        // 當 API 無法連線時，顯示假資料讓你預覽版面
        renderLeaderboard([
            { rank: 1, username: '小櫻', score: 9999 },
            { rank: 2, username: '李小狼', score: 8500 },
            { rank: 3, username: '知世', score: 7200 },
            { rank: 4, username: '雪兔', score: 6000 },
            { rank: 5, username: '桃矢', score: 5000 },
        ]);
    }
}

function renderLeaderboard(rankings) {
    const list = document.getElementById('ranking-list');
    list.innerHTML = ''; // 清空預設內容

    rankings.forEach(user => {
        const card = document.createElement('div');
        card.className = 'rank-card'; // 改用與商店相同的卡片設計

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

        // 卡片內部結構
        card.innerHTML = `
            <div class="rank-circle ${rankClass}">
                ${crownHtml}
                ${user.rank}
            </div>
            <div class="username">${user.username}</div>
            <div class="score">
                <span style="font-size:14px; color:#999; margin-right:5px;">🪙</span>${user.score}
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