document.addEventListener("DOMContentLoaded", async () => {
    
    // --- 1. 向後端 API 請求關卡資料 ---
    let levelsData = [];
    try {
        // 如果你的前端跟後端是不同 port (例如前端 5500, 後端 8000)，
        // 這裡可能要改成絕對路徑 fetch('http://localhost:8000/api/levels')
        // 改成絕對路徑 (加上 http://localhost:8000)：
        const response = await fetch('http://localhost:5000/api/levels');
        const data = await response.json();
        levelsData = data.levels;
    } catch (error) {
        console.error("獲取關卡資料失敗:", error);
        alert("無法載入關卡，請檢查後端 FastAPI 伺服器是否已啟動！");
        return; // 終止程式
    }

    // --- 2. 獲取 DOM 元素 ---
    const mapContainer = document.getElementById('map-container');
    const svgContainer = document.getElementById('tunnel-svg');
    const world = document.getElementById('underground-world');
    
    // 設定排版參數
    const VERTICAL_SPACING = window.innerHeight * 0.3; 
    const START_Y = 150; 
    world.style.height = `${START_Y + (levelsData.length * VERTICAL_SPACING)}px`;

    let pathD = ""; 
    let currentUnlockedId = null; 

    // --- 3. 動態生成關卡石頭與計算路徑 ---
    levelsData.forEach((level, index) => {
        const isLeft = index % 2 === 0;
        const xPos = isLeft ? window.innerWidth * 0.3 : window.innerWidth * 0.7;
        const yPos = START_Y + (index * VERTICAL_SPACING);

        if (index === 0) {
            pathD += `M ${window.innerWidth * 0.5} 0 C ${window.innerWidth * 0.5} 80, ${xPos} ${yPos - 50}, ${xPos} ${yPos} `;
        } else {
            const prevIsLeft = (index - 1) % 2 === 0;
            const prevX = prevIsLeft ? window.innerWidth * 0.3 : window.innerWidth * 0.7;
            const prevY = START_Y + ((index - 1) * VERTICAL_SPACING);
            pathD += `S ${prevX} ${yPos - (VERTICAL_SPACING/2)}, ${xPos} ${yPos} `;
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
            if (level.status !== 'locked') {
                openInfoCard(level, stone);
            } else {
                alert("此關卡尚未解鎖喔！請先通關前面的關卡。");
            }
        });

        mapContainer.appendChild(stone);
    });

    svgContainer.innerHTML = `<path class="tunnel-path" d="${pathD}"></path>`;

    // --- 4. 建立並定位吉祥物 ---
    const pangolin = document.createElement('div');
    pangolin.className = 'pangolin';
    pangolin.id = 'pangolin-mascot';
    pangolin.innerHTML = `<div class="body"></div><div class="eye"></div>`;
    mapContainer.appendChild(pangolin);

    function moveMascotTo(levelId) {
        const targetStone = document.getElementById(`stone-${levelId}`);
        if (targetStone) {
            pangolin.style.left = targetStone.style.left;
            pangolin.style.top = targetStone.style.top;
            
            const xPos = parseFloat(targetStone.style.left);
            if (xPos > window.innerWidth / 2) {
                pangolin.style.transform = 'translate(-40px, -20px) scaleX(-1)'; 
            } else {
                pangolin.style.transform = 'translate(30px, -20px) scaleX(1)'; 
            }
        }
    }
    
    if (currentUnlockedId) moveMascotTo(currentUnlockedId);

    // --- 5. 彈出卡片邏輯 (動態塞入 API 資料) ---
    const modal = document.getElementById('info-modal');
    const closeBtn = document.getElementById('close-modal');
    const startBtn = document.getElementById('start-level-btn');
    let activeLevelData = null;

    function openInfoCard(level, stoneElement) {
        activeLevelData = level;
        
        // 塞入關卡名稱與花瓣數
        document.getElementById('card-title').innerText = level.title;
        document.getElementById('card-petals').innerText = level.petals;
        
        // 🌟 嚴格判斷：有無通關決定時間顯示
        if(level.status === 'completed') {
            document.getElementById('card-time').innerText = level.time || "未知";
            startBtn.innerText = "再次挑戰";
            startBtn.style.background = "#4caf50";
        } else {
            // 未通關，強制顯示 --:--
            document.getElementById('card-time').innerText = "--:--"; 
            startBtn.innerText = "開始挑戰";
            startBtn.style.background = "#3b82f6";
        }
        
        modal.classList.add('active');
    }

    closeBtn.addEventListener('click', () => modal.classList.remove('active'));

    // --- 6. 模擬通關與跳轉邏輯 ---
    startBtn.addEventListener('click', () => {
        if (activeLevelData.status === 'unlocked') {
            // 這裡未來會打 API 給後端告知「通關了」，目前先做前端視覺變化
            alert(`準備進入編輯器挑戰「${activeLevelData.title}」！`);
            // 實際專案中，這裡會是跳轉到解題頁面：
            // window.location.href = `/editor?level=${activeLevelData.id}`;
        } else if (activeLevelData.status === 'completed') {
            alert(`複習關卡「${activeLevelData.title}」！`);
            // window.location.href = `/editor?level=${activeLevelData.id}`;
        }
    });
});