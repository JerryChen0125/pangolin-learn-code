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

document.addEventListener("DOMContentLoaded", async () => {
    
    // --- 1. 向後端 API 請求關卡資料 ---
    let levelsData = [];
    try {
        // 保留您原本與後端溝通的 URL
        const response = await fetch('http://localhost:5000/api/levels');
        if (!response.ok) throw new Error("無法連接後端伺服器");
        const data = await response.json();
        levelsData = data.levels;
    } catch (error) {
        console.warn("⚠️ 獲取關卡資料失敗，啟用備用展示資料供前端預覽設計。", error);
        // 防呆機制：若後端沒開，提供模擬資料讓畫面能正常渲染展示
        levelsData = [
            { id: 1, title: "初入地底：變數誕生", petals: 3, status: "completed", time: "01:25" },
            { id: 2, title: "岔路抉擇：If-Else", petals: 2, status: "completed", time: "03:10" },
            { id: 3, title: "無盡迴圈：For 的試煉", petals: 0, status: "unlocked" },
            { id: 4, title: "陣列礦脈", petals: 0, status: "locked" },
            { id: 5, title: "函式的神秘祭壇", petals: 0, status: "locked" }
        ];
    }

    // --- 2. 獲取 DOM 元素 ---
    const mapContainer = document.getElementById('map-container');
    const pathBg = document.getElementById('path-bg');
    const pathLine = document.getElementById('path-line');
    const world = document.getElementById('underground-world');
    
    // 設定排版參數 (增加間距讓畫面更舒展)
    const VERTICAL_SPACING = window.innerHeight * 0.35; 
    const START_Y = 180; 
    world.style.height = `${START_Y + (levelsData.length * VERTICAL_SPACING)}px`;

    let pathD = ""; 
    let currentUnlockedId = null; 

    // --- 3. 動態生成關卡石頭與計算路徑 ---
    levelsData.forEach((level, index) => {
        const isLeft = index % 2 === 0;
        // 讓左右搖擺幅度自然一點
        const xPos = isLeft ? window.innerWidth * 0.35 : window.innerWidth * 0.65;
        const yPos = START_Y + (index * VERTICAL_SPACING);

        if (index === 0) {
            pathD += `M ${window.innerWidth * 0.5} 0 C ${window.innerWidth * 0.5} 100, ${xPos} ${yPos - 80}, ${xPos} ${yPos} `;
        } else {
            const prevIsLeft = (index - 1) % 2 === 0;
            const prevX = prevIsLeft ? window.innerWidth * 0.35 : window.innerWidth * 0.65;
            const prevY = START_Y + ((index - 1) * VERTICAL_SPACING);
            // 繪製平滑的 S 型曲線
            pathD += `C ${prevX} ${prevY + 100}, ${xPos} ${yPos - 100}, ${xPos} ${yPos} `;
        }

        const stone = document.createElement('div');
        stone.className = `stone ${level.status}`;
        stone.id = `stone-${level.id}`;
        stone.style.left = `${xPos}px`;
        stone.style.top = `${yPos}px`;
        stone.innerText = level.id;
        
        if (level.status === 'unlocked') {
            currentUnlockedId = level.id;
        }

        stone.addEventListener('click', () => {
            // 加入點擊小動畫回饋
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

    // 寫入兩條 SVG 路徑
    pathBg.setAttribute('d', pathD);
    pathLine.setAttribute('d', pathD);

    // --- 4. 建立並定位吉祥物 (升級版 HTML 結構) ---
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
            // 根據位置翻轉吉祥物方向
            if (xPos > window.innerWidth / 2) {
                pangolin.style.transform = 'translate(-60px, -20px) scaleX(-1)'; 
            } else {
                pangolin.style.transform = 'translate(40px, -20px) scaleX(1)'; 
            }
            
            // 讓視窗自動滾動到最新關卡
            setTimeout(() => {
                window.scrollTo({
                    top: parseFloat(targetStone.style.top) - window.innerHeight / 2,
                    behavior: 'smooth'
                });
            }, 500);
        }
    }
    
    // 如果全通關，停在最後一關；若有未解鎖的，停在當前挑戰關
    const targetId = currentUnlockedId || (levelsData.length > 0 ? levelsData[levelsData.length-1].id : null);
    if (targetId) setTimeout(() => moveMascotTo(targetId), 300);

    // --- 5. 彈出卡片邏輯 ---
    const modal = document.getElementById('info-modal');
    const closeBtn = document.getElementById('close-modal');
    const startBtn = document.getElementById('start-level-btn');
    let activeLevelData = null;

    function openInfoCard(level, stoneElement) {
        activeLevelData = level;
        
        document.getElementById('card-title').innerText = level.title;
        document.getElementById('card-petals').innerText = level.petals;
        
        // 狀態按鈕樣式切換
        startBtn.classList.remove('retry');
        if(level.status === 'completed') {
            document.getElementById('card-time').innerText = level.time || "未知";
            startBtn.innerText = "🔄 再次挑戰";
            startBtn.classList.add('retry');
        } else {
            document.getElementById('card-time').innerText = "--:--"; 
            startBtn.innerText = "⚔️ 開始挑戰";
        }
        
        modal.classList.add('active');
    }

    closeBtn.addEventListener('click', () => modal.classList.remove('active'));
    // 點擊黑屏也能關閉
    modal.addEventListener('click', (e) => {
        if(e.target === modal) modal.classList.remove('active');
    });

    // --- 6. 保留跳轉邏輯 ---
    startBtn.addEventListener('click', () => {
        if (activeLevelData.status === 'unlocked') {
            alert(`⚔️ 準備進入編輯器挑戰「${activeLevelData.title}」！`);
            // window.location.href = `/editor?level=${activeLevelData.id}`;
        } else if (activeLevelData.status === 'completed') {
            alert(`🔄 複習關卡「${activeLevelData.title}」！`);
            // window.location.href = `/editor?level=${activeLevelData.id}`;
        }
    });
    
    // 視窗縮放時重新計算 SVG 路徑（避免破圖）
    window.addEventListener('resize', () => {
        location.reload(); 
    });
});