document.addEventListener('DOMContentLoaded', () => {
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
        console.error('獲取排行榜失敗:', error);
        const list = document.getElementById('ranking-list');
        list.innerHTML = '<li style="color: red; font-size: 1.2rem;">無法載入排行榜，請確認 Flask 伺服器是否正在運行。</li>';
    }
}

function renderLeaderboard(rankings) {
    const list = document.getElementById('ranking-list');
    list.innerHTML = ''; // 清空預設內容

    rankings.forEach(user => {
        const li = document.createElement('li');
        li.className = 'ranking-item';

        // 判斷是否為第一名，加上草圖中的紅色火花
        let fireHtml = '';
        if (user.rank === 1) {
            fireHtml = '<span class="fire-icon">🔥</span>'; 
        }

        li.innerHTML = `
            <div class="rank-circle">
                ${fireHtml}
                ${user.rank}
            </div>
            <div class="username">${user.username}</div>
            <div class="score">${user.score} 瓣</div>
        `;
        
        list.appendChild(li);
    });
}