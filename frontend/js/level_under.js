// frontend/js/level_under.js

// 1. 生成背景漂浮粒子 (完全保留你的原創代碼)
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

// 2. 轉換秒數為 MM:SS 的輔助函數
function formatTime(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined) return null;
    const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const s = String(totalSeconds % 60).padStart(2, '0');
    return `${m}:${s}`;
}

document.addEventListener("DOMContentLoaded", async () => {
    

    //  前測攔截 (Pretest Guard)
    // =========================================
    try {
        const checkRes = await fetch('/api/pretest/status', { credentials: 'include' });
        if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (!checkData.has_completed) {
                // 如果沒做過前測，直接強迫導向前測頁面
                window.location.replace("pretest.html");
                return; // 終止後續的關卡渲染
            }
        } else if (checkRes.status === 401) {
            window.location.replace("login.html");
            return;
        }
    } catch(e) {
        console.warn("無法檢查前測狀態，允許放行以防死鎖", e);
    }
    // =========================================
    //  修正 1：取得花瓣 (加入 credentials)
    // =========================================
    async function fetchPetalsInfo() {
        try {
            const response = await fetch('/api/user/petals', {
                credentials: 'include' // 🔑 必須加上
            });
            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }
            if (response.ok) {
                const data = await response.json();
                document.getElementById('history-petals').innerText = (data.total_petals || 0).toLocaleString();
                document.getElementById('trade-petals').innerText = (data.own_crystal || 0).toLocaleString();
            }
        } catch (error) {
            console.error("無法取得花瓣礦石資料:", error);
        }
    }

    fetchPetalsInfo();

    // =========================================
    //  修正 2：取得關卡 (加入 credentials)
    // =========================================
    let levelsData = [];
    try {
        const response = await fetch('/api/levels', {
            credentials: 'include' // 🔑 必須加上
        });
        
        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (!response.ok) throw new Error("無法連接後端伺服器");
        const data = await response.json();
        levelsData = data.levels || data; 
        
    } catch (error) {
        console.warn("⚠️ 獲取關卡資料失敗，啟用備用展示資料。", error);
        levelsData = [
            { id: 1, title: "初入地底：變數誕生", petals: 3, status: "completed", time: "01:25" },
            { id: 2, title: "岔路抉擇：If-Else", petals: 2, status: "completed", time: "03:10" },
            { id: 3, title: "無盡迴圈：For 的試煉", petals: 0, status: "unlocked" },
            { id: 4, title: "陣列礦脈", petals: 0, status: "locked" },
            { id: 5, title: "函式的神秘祭壇", petals: 0, status: "locked" }
        ];
    }

    if (!Array.isArray(levelsData)) levelsData = [];

    // --- 3. 渲染邏輯 (使用 .stone 與百分比座標) ---
    const mapContainer = document.getElementById('map-container');
    const world = document.getElementById('underground-world');
    
    // 恢復你原本的間距計算
    const VERTICAL_SPACING = window.innerHeight * 0.35; 
    const START_Y = 180; 
    if (world) world.style.height = `${START_Y + (levelsData.length * VERTICAL_SPACING)}px`;

    let pathD = ""; 
    let currentUnlockedId = null; 

    levelsData.forEach((level, index) => {
        const levelId = level.id || level.level_id;

        //  左右晃動演算法 (35% vs 65%)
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
        
        if (level.status === 'unlocked') currentUnlockedId = levelId;

        stone.addEventListener('click', () => {
            stone.style.transform = `translate(-50%, -50%) scale(0.9)`;
            setTimeout(() => stone.style.transform = `translate(-50%, -50%) scale(1.15)`, 150);

            if (level.status !== 'locked') {
                setTimeout(() => openInfoCard(level, stone), 150);
            } else {
                setTimeout(() => alert("🔒 此關卡尚未解鎖喔！"), 150);
            }
        });

        mapContainer.appendChild(stone);
    });

    //  將生成的座標套用到遮罩挖洞系統與引導線上
    const maskPathOuter = document.getElementById('mask-path-outer');
    const maskPathInner = document.getElementById('mask-path-inner');
    const pathLine = document.getElementById('path-line');

    if (maskPathOuter) maskPathOuter.setAttribute('d', pathD);
    if (maskPathInner) maskPathInner.setAttribute('d', pathD);
    if (pathLine) pathLine.setAttribute('d', pathD);

    // --- 4. 建立穿山甲吉祥物 (替換為 JSON 動畫) ---
    const pangolin = document.createElement('div');
    pangolin.className = 'pangolin';
    pangolin.id = 'pangolin-mascot';
    mapContainer.appendChild(pangolin);

    // 載入 JSON 動畫 (請確認你的 HTML 已經引入了 lottie-web)
    lottie.loadAnimation({
        container: pangolin, // 指定容器
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: './assets/character/揮手.json' // ⚠️ 注意：請將這裡替換成您實際存放 JSON 檔案的路徑
    });

    function moveMascotTo(levelId) {
        const targetStone = document.getElementById(`stone-${levelId}`);
        if (targetStone) {
            pangolin.style.left = targetStone.style.left;
            pangolin.style.top = targetStone.style.top;
            const xPos = parseFloat(targetStone.style.left);
            pangolin.style.transform = xPos > window.innerWidth / 2 ? 'translate(-60px, -20px) scaleX(-1)' : 'translate(40px, -20px) scaleX(1)';
            
            setTimeout(() => {
                window.scrollTo({ top: parseFloat(targetStone.style.top) - window.innerHeight / 2, behavior: 'smooth' });
            }, 500);
        }
    }
    
    const targetId = currentUnlockedId || (levelsData.length > 0 ? (levelsData[levelsData.length-1].id || levelsData[levelsData.length-1].level_id) : null);
    if (targetId) setTimeout(() => moveMascotTo(targetId), 300);

    // --- 5. 彈出卡片邏輯 (完全保留原版) ---
    const modal = document.getElementById('info-modal');
    const closeBtn = document.getElementById('close-modal');
    const startBtn = document.getElementById('start-level-btn');
    let activeLevelData = null;

    function openInfoCard(level, stoneElement) {
        activeLevelData = level;
        document.getElementById('card-title').innerText = level.title;
        document.getElementById('card-petals').innerText = level.petals || 0;
        document.getElementById('card-petals-second').innerText = level.pass_crystal || 0;
        document.getElementById('card-petals-third').innerText = level.repeat_pass_fertilizer || 0;
        
        // 把通關次數塞入卡片中
        const passCountEl = document.getElementById('card-pass-count');
        if (passCountEl) passCountEl.innerText = level.pass_count || 0;
        
        if (startBtn) {
            startBtn.classList.remove('retry');
            if(level.status === 'completed') {
                document.getElementById('card-time').innerText = formatTime(level.time_spent) || level.time || "未知";
                startBtn.innerText = "再次挑戰";
                startBtn.classList.add('retry');
            } else {
                document.getElementById('card-time').innerText = "--:--"; 
                startBtn.innerText = "開始挑戰";
            }
        }
        if (modal) modal.classList.add('active');
    }

    if (closeBtn) closeBtn.addEventListener('click', () => modal.classList.remove('active'));
    if (modal) modal.addEventListener('click', (e) => { if(e.target === modal) modal.classList.remove('active'); });

    // --- 6. 跳轉邏輯 ---
    if (startBtn) {
        startBtn.addEventListener('click', () => {
            if (activeLevelData) {
                const passId = activeLevelData.id || activeLevelData.level_id;
                window.location.href = `game.html?level=${passId}`;
            }
        });
    }
    
    window.addEventListener('resize', () => { location.reload(); });
});