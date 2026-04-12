// 🌟 檢查登入狀態：相容 localStorage 與 sessionStorage
if (!localStorage.getItem("user_id") && !sessionStorage.getItem("userData")) {
    alert("您尚未登入或登入已過期，請先登入！");
    window.location.replace("login.html");
}

// frontend/js/level_under.js

// 生成背景漂浮粒子
const particleContainer = document.getElementById('particles-container');
for(let i=0; i<30; i++) {
    let p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.top = Math.random() * 100 + 'vh';
    p.style.animationDelay = (Math.random() * 5) + 's';
    p.style.animationDuration = (5 + Math.random() * 5) + 's';
    particleContainer.appendChild(p);
}

// 🌟 轉換秒數為 MM:SS 的輔助函數
function formatTime(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined) return null;
    const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const s = String(totalSeconds % 60).padStart(2, '0');
    return `${m}:${s}`;
}

document.addEventListener("DOMContentLoaded", async () => {
    
    // =========================================
    // 🌟 新增：取得並顯示花瓣數量的功能
    // =========================================
    async function fetchPetalsInfo() {
        try {
            const response = await fetch('http://localhost:5000/api/user/petals');
            if (response.ok) {
                const data = await response.json();
                // 將抓到的數字寫入右上角的 span 中，並加上千位數逗號更美觀
                document.getElementById('history-petals').innerText = (data.total_petals || 0).toLocaleString();
                document.getElementById('trade-petals').innerText = (data.own_petals || 0).toLocaleString();
            }
        } catch (error) {
            console.error("無法取得花瓣資料:", error);
        }
    }

    // 網頁載入時立刻呼叫
    fetchPetalsInfo();

    // --- 1. 向後端 API 請求關卡資料 ---
    let levelsData = [];
    try {
        const response = await fetch('http://localhost:5000/api/levels');
        if (!response.ok) throw new Error("無法連接後端伺服器");
        const data = await response.json();
        
        // 核心修正：防呆機制，相容兩種 JSON 格式！
        levelsData = data.levels || data; 
        
    } catch (error) {
        console.warn("⚠️ 獲取關卡資料失敗，啟用備用展示資料供前端預覽設計。", error);
        levelsData = [
            { id: 1, title: "初入地底：變數誕生", petals: 3, status: "completed", time: "01:25" },
            { id: 2, title: "岔路抉擇：If-Else", petals: 2, status: "completed", time: "03:10" },
            { id: 3, title: "無盡迴圈：For 的試煉", petals: 0, status: "unlocked" },
            { id: 4, title: "陣列礦脈", petals: 0, status: "locked" },
            { id: 5, title: "函式的神秘祭壇", petals: 0, status: "locked" }
        ];
    }

    // 第二道防護：確保 levelsData 絕對是陣列，防止後續 forEach 崩潰
    if (!Array.isArray(levelsData)) {
        levelsData = [];
    }

    // --- 2. 獲取 DOM 元素 ---
    const mapContainer = document.getElementById('map-container');
    const pathBg = document.getElementById('path-bg');
    const pathLine = document.getElementById('path-line');
    const world = document.getElementById('underground-world');
    
    const VERTICAL_SPACING = window.innerHeight * 0.35; 
    const START_Y = 180; 
    world.style.height = `${START_Y + (levelsData.length * VERTICAL_SPACING)}px`;

    let pathD = ""; 
    let currentUnlockedId = null; 

    // --- 3. 動態生成關卡石頭與計算路徑 ---
    levelsData.forEach((level, index) => {
        // 從資料庫抓來的 id 可能是字串或數字，統一取用
        const levelId = level.id || level.level_id;

        const isLeft = index % 2 === 0;
        const xPos = isLeft ? window.innerWidth * 0.35 : window.innerWidth * 0.65;
        const yPos = START_Y + (index * VERTICAL_SPACING);

        if (index === 0) {
            pathD += `M ${window.innerWidth * 0.5} 0 C ${window.innerWidth * 0.5} 100, ${xPos} ${yPos - 80}, ${xPos} ${yPos} `;
        } else {
            const prevIsLeft = (index - 1) % 2 === 0;
            const prevX = prevIsLeft ? window.innerWidth * 0.35 : window.innerWidth * 0.65;
            const prevY = START_Y + ((index - 1) * VERTICAL_SPACING);
            pathD += `C ${prevX} ${prevY + 100}, ${xPos} ${yPos - 100}, ${xPos} ${yPos} `;
        }

        const stone = document.createElement('div');
        stone.className = `stone ${level.status}`;
        stone.id = `stone-${levelId}`;
        stone.style.left = `${xPos}px`;
        stone.style.top = `${yPos}px`;
        stone.innerText = levelId;
        
        if (level.status === 'unlocked') {
            currentUnlockedId = levelId;
        }

        stone.addEventListener('click', () => {
            stone.style.transform = `translate(-50%, -50%) scale(0.9)`;
            setTimeout(() => stone.style.transform = `translate(-50%, -50%) scale(1.15)`, 150);

            if (level.status !== 'locked') {
                setTimeout(() => openInfoCard(level, stone), 150);
            } else {
                setTimeout(() => alert("🔒 此關卡尚未解鎖喔！請先通關前面的關卡。"), 150);
            }
        });

        mapContainer.appendChild(stone);
    });

    pathBg.setAttribute('d', pathD);
    pathLine.setAttribute('d', pathD);

    // --- 4. 建立並定位吉祥物 ---
    const pangolin = document.createElement('div');
    pangolin.className = 'pangolin';
    pangolin.id = 'pangolin-mascot';
    pangolin.innerHTML = `
        <div class="body">
            <div class="face">
                <div class="eye"></div>
            </div>
            <div class="hand"></div>
        </div>
    `;
    mapContainer.appendChild(pangolin);

    function moveMascotTo(levelId) {
        const targetStone = document.getElementById(`stone-${levelId}`);
        if (targetStone) {
            pangolin.style.left = targetStone.style.left;
            pangolin.style.top = targetStone.style.top;
            
            const xPos = parseFloat(targetStone.style.left);
            if (xPos > window.innerWidth / 2) {
                pangolin.style.transform = 'translate(-60px, -20px) scaleX(-1)'; 
            } else {
                pangolin.style.transform = 'translate(40px, -20px) scaleX(1)'; 
            }
            
            setTimeout(() => {
                window.scrollTo({
                    top: parseFloat(targetStone.style.top) - window.innerHeight / 2,
                    behavior: 'smooth'
                });
            }, 500);
        }
    }
    
    // 定位到最新解鎖的關卡
    const targetId = currentUnlockedId || (levelsData.length > 0 ? (levelsData[levelsData.length-1].id || levelsData[levelsData.length-1].level_id) : null);
    if (targetId) setTimeout(() => moveMascotTo(targetId), 300);

    // --- 5. 彈出卡片邏輯 ---
    const modal = document.getElementById('info-modal');
    const closeBtn = document.getElementById('close-modal');
    const startBtn = document.getElementById('start-level-btn');
    let activeLevelData = null;

    function openInfoCard(level, stoneElement) {
        activeLevelData = level;
        
        document.getElementById('card-title').innerText = level.title;
        document.getElementById('card-petals').innerText = level.petals || 0;
        document.getElementById('card-petals-second').innerText = level.secondpass_petals || 0;
        document.getElementById('card-petals-third').innerText = level.threepass_petals || 0;
        
        startBtn.classList.remove('retry');
        
        if(level.status === 'completed') {
            const formattedTime = formatTime(level.time_spent);
            document.getElementById('card-time').innerText = formattedTime || level.time || "未知";
            
            startBtn.innerText = "再次挑戰";
            startBtn.classList.add('retry');
        } else {
            document.getElementById('card-time').innerText = "--:--"; 
            startBtn.innerText = "開始挑戰";
        }
        
        modal.classList.add('active');
    }

    closeBtn.addEventListener('click', () => modal.classList.remove('active'));
    modal.addEventListener('click', (e) => {
        if(e.target === modal) modal.classList.remove('active');
    });

    // --- 6. 正式串接跳轉邏輯 ---
    startBtn.addEventListener('click', () => {
        if (activeLevelData) {
            const passId = activeLevelData.id || activeLevelData.level_id;
            window.location.href = `game.html?level=${passId}`;
        }
    });
    
    window.addEventListener('resize', () => {
        location.reload(); 
    });
});