let isLoggedIn = false;

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

document.addEventListener('DOMContentLoaded', () => {
    console.log("leaderboard.js 讀取成功！");
    fetchLeaderboardData();

    // =========================================
    // 智慧判斷返回按鈕：未登入回首頁，已登入回關卡頁
    // 改為點擊時即時向 /api/user/profile 確認登入狀態，
    // 不再依賴排行榜的 current_user（admin / 無花瓣帳號會是 null）
    // =========================================
    const backBtns = document.querySelectorAll('a[href*="levels.html"], .back-btn, .back-button, button[onclick*="levels.html"]');
    backBtns.forEach(btn => {
        if (btn.hasAttribute('onclick')) {
            btn.removeAttribute('onclick');
        }

        btn.addEventListener('click', async (e) => {
            e.preventDefault();

            // 排行榜 API 已確認登入，直接走
            if (isLoggedIn) {
                window.location.href = "levels.html";
                return;
            }

            // 否則即時確認一次 session
            try {
                const res = await fetch('/api/user/profile', { credentials: 'include' });
                window.location.href = res.ok ? "levels.html" : "index.html";
            } catch (err) {
                window.location.href = "index.html";
            }
        });
    });


});

async function fetchLeaderboardData() {
    try {
        // 呼叫 Flask 後端的 API (路由絕對不變)
        const response = await fetch('/api/leaderboard?limit=50', {
            credentials: 'include' 
        });
        
        if (!response.ok) {
            throw new Error('網路回應異常');
        }
        
        const data = await response.json();
        console.log("成功從資料庫讀取排行榜"); // 檢查連線狀態用

        isLoggedIn = data.current_user !== null;
        // 傳入排行榜與當前使用者資料
        renderLeaderboard(data.rankings, data.current_user);
    } catch (error) {
        console.log('⚠️ 無法連接 API，進入備用資料區塊。錯誤原因:', error);
        
        // 👇 將備用資料改成與 db.sql 完全一致的 total_petals 測試資料 (並補上通關數假資料)
        renderLeaderboard([
            { rank: 1, username: 'student3', score: 110, completed_levels: 5 },
            { rank: 2, username: 'student2', score: 80, completed_levels: 3 },
            { rank: 3, username: 'student1', score: 60, completed_levels: 1 }
        ], null);
    }
}

function renderLeaderboard(rankings, currentUser) {
    const list = document.getElementById('ranking-list');
    list.innerHTML = ''; 

    // 繪製前 50 名
    rankings.forEach(user => {
        const card = createRankCard(user, false);
        list.appendChild(card);
    });

    // 處理當前使用者的底部列
    const userBar = document.getElementById('current-user-bar');
    if (currentUser) {
        userBar.style.display = 'block';
        userBar.innerHTML = ''; 
        const card = createRankCard(currentUser, true);
        userBar.appendChild(card);
    } else {
        userBar.style.display = 'none';
    }
}

// 將原本產生卡片的邏輯獨立出來，讓前 50 名跟當前使用者都能共用
function createRankCard(user, isCurrentUser = false) {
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

    // 當前使用者加上標籤辨識
    let userTag = isCurrentUser ? '<span style="font-size:12px; color:#ff6b81; margin-left:5px;">(您)</span>' : '';

    card.innerHTML = `
        <div class="rank-circle ${rankClass}">
            ${crownHtml}
            ${user.rank}
        </div>
        <div class="username">${escapeHTML(user.username)}${userTag}</div>
        <div class="level-progress">${user.completed_levels} 關</div>
        <div class="score">
            <span style="font-size:14px; color:#999; margin-right:5px;">🌸</span>${user.score}
        </div>
    `;
    
    return card;
}