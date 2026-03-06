document.addEventListener("DOMContentLoaded", () => {
    // 假資料：你的關卡列表 (可以隨意新增，地圖會自動無限往下長！)
    const levelsData = [
        { id: 1, title: '初探地洞 (輸入與輸出)', petals: 10, time: '02:30', status: 'completed' },
        { id: 2, title: '變數的土壤', petals: 15, time: '--:--', status: 'unlocked' },
        { id: 3, title: '條件判斷的岔路', petals: 20, time: '--:--', status: 'locked' },
        { id: 4, title: '無盡迴圈的迷宮', petals: 25, time: '--:--', status: 'locked' },
        { id: 5, title: '陣列礦坑', petals: 30, time: '--:--', status: 'locked' },
        { id: 6, title: '指標深淵', petals: 50, time: '--:--', status: 'locked' }
    ];

    const mapContainer = document.getElementById('map-container');
    const svgContainer = document.getElementById('tunnel-svg');
    const world = document.getElementById('underground-world');
    
    // 設定排版參數：每個關卡垂直間距 30vh (確保畫面一次顯示約三個)
    const VERTICAL_SPACING = window.innerHeight * 0.3; 
    const START_Y = 150; // 第一關距離頂部的距離
    
    // 計算整個地下世界的總高度
    world.style.height = `${START_Y + (levelsData.length * VERTICAL_SPACING)}px`;

    let pathD = ""; // 儲存 SVG 地道路徑
    let currentUnlockedId = null; // 紀錄吉祥物該待在哪裡

    // 1. 動態生成關卡石頭與計算路徑
    levelsData.forEach((level, index) => {
        // 交錯擺放：偶數關卡在左邊 (30%)，奇數在右邊 (70%)
        const isLeft = index % 2 === 0;
        const xPos = isLeft ? window.innerWidth * 0.3 : window.innerWidth * 0.7;
        const yPos = START_Y + (index * VERTICAL_SPACING);

        // 紀錄地道 SVG 的路徑點
        if (index === 0) {
            // 從地洞 (畫面正中央頂部) 連接下來
            pathD += `M ${window.innerWidth * 0.5} 0 C ${window.innerWidth * 0.5} 80, ${xPos} ${yPos - 50}, ${xPos} ${yPos} `;
        } else {
            // 計算上一個點的座標畫出漂亮的 S 型貝茲曲線
            const prevIsLeft = (index - 1) % 2 === 0;
            const prevX = prevIsLeft ? window.innerWidth * 0.3 : window.innerWidth * 0.7;
            const prevY = START_Y + ((index - 1) * VERTICAL_SPACING);
            pathD += `S ${prevX} ${yPos - (VERTICAL_SPACING/2)}, ${xPos} ${yPos} `;
        }

        // 建立石頭 DOM 元素
        const stone = document.createElement('div');
        stone.className = `stone ${level.status}`;
        stone.id = `stone-${level.id}`;
        stone.style.left = `${xPos}px`;
        stone.style.top = `${yPos}px`;
        stone.innerText = level.id;
        
        // 紀錄目前的最新解鎖關卡給吉祥物站
        if (level.status === 'unlocked') {
            currentUnlockedId = level.id;
        }

        // 綁定點擊事件 (只有已解鎖或通關的才能點)
        stone.addEventListener('click', () => {
            if (level.status !== 'locked') {
                openInfoCard(level, stone);
            } else {
                alert("此關卡尚未解鎖喔！請先通關前面的關卡。");
            }
        });

        mapContainer.appendChild(stone);
    });

    // 繪製 SVG 地道
    svgContainer.innerHTML = `<path class="tunnel-path" d="${pathD}"></path>`;

    // 2. 建立並定位吉祥物
    const pangolin = document.createElement('div');
    pangolin.className = 'pangolin';
    pangolin.id = 'pangolin-mascot';
    pangolin.innerHTML = `<div class="body"></div><div class="eye"></div>`;
    mapContainer.appendChild(pangolin);

    // 將吉祥物移動到目前關卡的函數
    function moveMascotTo(levelId) {
        const targetStone = document.getElementById(`stone-${levelId}`);
        if (targetStone) {
            pangolin.style.left = targetStone.style.left;
            pangolin.style.top = targetStone.style.top;
            
            // 判斷石頭在左邊還右邊，決定吉祥物面朝哪裡
            const xPos = parseFloat(targetStone.style.left);
            if (xPos > window.innerWidth / 2) {
                pangolin.style.transform = 'translate(-40px, -20px) scaleX(-1)'; // 在右邊，面向左
            } else {
                pangolin.style.transform = 'translate(30px, -20px) scaleX(1)'; // 在左邊，面向右
            }
        }
    }
    
    // 初始就位
    if (currentUnlockedId) moveMascotTo(currentUnlockedId);

    // --- 彈出卡片邏輯 ---
    const modal = document.getElementById('info-modal');
    const closeBtn = document.getElementById('close-modal');
    const startBtn = document.getElementById('start-level-btn');
    let activeLevelData = null;

    function openInfoCard(level, stoneElement) {
        activeLevelData = level;
        document.getElementById('card-title').innerText = level.title;
        document.getElementById('card-petals').innerText = level.petals;
        document.getElementById('card-time').innerText = level.time;
        
        if(level.status === 'completed') {
            startBtn.innerText = "再次挑戰";
            startBtn.style.background = "#4caf50";
        } else {
            startBtn.innerText = "開始挑戰 (模擬通關)";
            startBtn.style.background = "#3b82f6";
        }
        
        modal.classList.add('active');
    }

    closeBtn.addEventListener('click', () => modal.classList.remove('active'));

    // --- 模擬通關邏輯 ---
    startBtn.addEventListener('click', () => {
        if (activeLevelData.status === 'unlocked') {
            alert(`恭喜通關「${activeLevelData.title}」！獲得 ${activeLevelData.petals} 片櫻花花瓣🌸`);
            
            // 1. 將本關變成綠色 completed
            activeLevelData.status = 'completed';
            document.getElementById(`stone-${activeLevelData.id}`).className = 'stone completed';
            
            // 2. 解鎖下一關
            const nextLevelIndex = levelsData.findIndex(l => l.id === activeLevelData.id) + 1;
            if (nextLevelIndex < levelsData.length) {
                const nextLevel = levelsData[nextLevelIndex];
                nextLevel.status = 'unlocked';
                document.getElementById(`stone-${nextLevel.id}`).className = 'stone unlocked';
                
                // 3. 吉祥物往下走！
                moveMascotTo(nextLevel.id);

                // 4. 視窗自動往下滾動一點點
                window.scrollBy({ top: VERTICAL_SPACING, behavior: 'smooth' });
            }
            modal.classList.remove('active');
        } else {
            // 單純重新導向到編輯器畫面
            alert(`進入關卡編輯器... (這裡未來可換成 window.location.href='/editor')`);
        }
    });
});