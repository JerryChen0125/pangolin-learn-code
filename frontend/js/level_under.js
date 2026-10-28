// frontend/js/level_under.js

// 1. 生成背景漂浮粒子
const particleContainer = document.getElementById('particles-container');
if (particleContainer) {
    for(let i=0; i<30; i++) {
        let p = document.createElement('div');
        p.className = 'particle';
        p.style.left = Math.random() * 100 + 'vw';
        p.style.top = Math.random() * 100 + 'vh';
        p.style.animationDelay = (Math.random() * 5) + 's';
        p.style.animationDuration = (5 + Math.random() * 5) + 's';
        particleContainer.appendChild(p);
    }
}

// 2. 轉換秒數為 MM:SS 的輔助函數
function formatTime(totalSeconds) {
    if (totalSeconds === null || totalSeconds === undefined) return null;
    const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const s = String(totalSeconds % 60).padStart(2, '0');
    return `${m}:${s}`;
}

const CUSTOM_ORDER = [
    'basic concepts',
    'basic concept',
    'input and output',
    'operation',
    'flow control',
    'loop',
    'array',
    'pointer'
];

function getOrderIndex(labelStr) {
    if (!labelStr) return 99;
    const lower = labelStr.toLowerCase();
    const idx = CUSTOM_ORDER.findIndex(o => lower.includes(o) || o.includes(lower));
    return idx !== -1 ? idx : 99;
}

const LABEL_MAP = {
    'basic concepts': '基礎練習',
    'basic concept': '基礎練習',
    'operation': '運算',
    'flow control': '流程控制',
    'loop': '迴圈',
    'array': '陣列',
    'pointer': '指標'
};

function getDisplayName(labelStr) {
    if (!labelStr) return '';
    const lower = labelStr.toLowerCase().trim();
    for (const [key, val] of Object.entries(LABEL_MAP)) {
        if (lower === key || lower.includes(key) || key.includes(lower)) {
            return val;
        }
    }
    return labelStr;
}

document.addEventListener("DOMContentLoaded", async () => {

    // 左側關卡選單收合功能
    const labelWrapper = document.getElementById('label-filter-wrapper');
    const labelToggleBtn = document.getElementById('label-toggle-btn');

    if (labelWrapper && labelToggleBtn) {
        labelToggleBtn.addEventListener('click', () => {
            const isCollapsed = labelWrapper.classList.toggle('collapsed');

            labelToggleBtn.textContent = isCollapsed ? '☷' : '☰';
            labelToggleBtn.setAttribute(
                'aria-expanded',
                String(!isCollapsed)
            );
            labelToggleBtn.setAttribute(
                'aria-label',
                isCollapsed ? '展開關卡選單' : '收合關卡選單'
            );
        });
    }

    // 檢查前測
    try {
        const checkRes = await fetch('/api/pretest/status', { credentials: 'include' });
        if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (!checkData.has_completed) {
                window.location.replace("pretest.html");
                return;
            }
        } else if (checkRes.status === 401) {
            window.location.replace("login.html");
            return;
        }
    } catch(e) {
        console.warn("無法檢查前測狀態，允許放行以防死鎖", e);
    }

    // 取得花瓣與礦石
    async function fetchPetalsInfo() {
        try {
            const response = await fetch('/api/user/petals', { credentials: 'include' });
            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }
            if (response.ok) {
                const data = await response.json();
                const historyEl = document.getElementById('history-petals');
                const tradeEl = document.getElementById('trade-petals');
                if (historyEl) historyEl.innerText = (data.total_petals || 0).toLocaleString();
                if (tradeEl) tradeEl.innerText = (data.own_crystal || 0).toLocaleString();
            }
        } catch (error) {
            console.error("無法取得花瓣礦石資料:", error);
        }
    }
    fetchPetalsInfo();

    // 取得當前網址標籤參數
    const urlParams = new URLSearchParams(window.location.search);
    let activeLabel = urlParams.get('label') || '';

    // 取得主題分類選單
    async function fetchAndRenderLabels() {
        const labelBar = document.getElementById('label-filter-bar');
        if (!labelBar) return;
        labelBar.innerHTML = '';

        try {
            const res = await fetch('/api/levels/labels', { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                const rawLabels = (data.labels || []).filter(item =>
                    typeof item.label === 'string' && item.label.trim() &&
                    item.label.trim().toLowerCase() !== 'all'
                );
                
                rawLabels.sort((a, b) => getOrderIndex(a.label) - getOrderIndex(b.label));

                const selectedLabel = rawLabels.find(item =>
                    item.label.toLowerCase() === activeLabel.toLowerCase()
                );
                activeLabel = selectedLabel?.label || rawLabels[0]?.label || '';
                const currentUrl = new URL(window.location.href);
                if (activeLabel) currentUrl.searchParams.set('label', activeLabel);
                else currentUrl.searchParams.delete('label');
                window.history.replaceState(null, '', currentUrl);

                rawLabels.forEach(item => {
                    const labelName = item.label;
                    const displayName = getDisplayName(labelName);
                    const isSelected = activeLabel.toLowerCase() === labelName.toLowerCase();

                    const tab = document.createElement('button');
                    tab.className = `label-tab ${isSelected ? 'active' : ''}`;
                    tab.innerHTML = `<span>${displayName}</span> <span class="label-badge">${item.completed}/${item.total}</span>`;
                    tab.addEventListener('click', () => switchLabel(labelName));
                    labelBar.appendChild(tab);
                });
            }
            else throw new Error('無法載入主題分類');
        } catch (e) {
            activeLabel = '';
            console.error("載入主題分類失敗", e);
        }
    }

    async function switchLabel(label) {
        activeLabel = label;
        const newUrl = `${window.location.pathname}?label=${encodeURIComponent(label)}`;
        window.history.pushState({ path: newUrl }, '', newUrl);
        await fetchAndRenderLabels();
        await loadAndRenderLevels();
    }

    let levelsData = [];

    async function loadAndRenderLevels() {
        const mapContainer = document.getElementById('map-container');
        if (mapContainer) mapContainer.innerHTML = '';

        if (!activeLabel) {
            levelsData = [];
            renderMap();
            return;
        }

        try {
            const endpoint = `/api/levels?label=${encodeURIComponent(activeLabel)}`;
            
            const response = await fetch(endpoint, { credentials: 'include' });
            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }

            if (!response.ok) throw new Error("無法連接後端伺服器");
            const data = await response.json();
            levelsData = data.levels || data; 
        } catch (error) {
            console.warn("獲取關卡資料失敗", error);
            levelsData = [];
        }

        if (!Array.isArray(levelsData)) levelsData = [];

        renderMap();
    }

    function renderMap() {
        const mapContainer = document.getElementById('map-container');
        const world = document.getElementById('underground-world');
        if (!mapContainer) return;

        mapContainer.innerHTML = '';

        const VERTICAL_SPACING = window.innerHeight * 0.35; 
        const START_Y = 180; 
        if (world) world.style.height = `${START_Y + Math.max(1, levelsData.length) * VERTICAL_SPACING}px`;

        let pathD = ""; 
        let currentUnlockedId = null; 

        levelsData.forEach((level, index) => {
            const realLevelId = level.id || level.level_id;
            const displayIndex = index + 1; // 從第 1 關開始順序顯示
            level.displayIndex = displayIndex;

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
            stone.id = `stone-${realLevelId}`;
            stone.style.left = `${xPos}px`;
            stone.style.top = `${yPos}px`;
            stone.innerText = displayIndex; // 石頭刻字顯示從 1 開始
            
            if (level.status === 'unlocked' && currentUnlockedId === null) {
                currentUnlockedId = realLevelId;
            }

            stone.addEventListener('click', () => {
                // 如果關卡已鎖住，點擊後不會有任何反應或提示
                if (level.status === 'locked') return;

                // 只有解鎖的關卡才會有縮放動畫與開啟資訊卡的行為
                stone.style.transform = `translate(-50%, -50%) scale(0.9)`;
                setTimeout(() => stone.style.transform = `translate(-50%, -50%) scale(1.15)`, 150);
                setTimeout(() => openInfoCard(level, stone), 150);
            });

            mapContainer.appendChild(stone);
        });

        const maskPathOuter = document.getElementById('mask-path-outer');
        const maskPathInner = document.getElementById('mask-path-inner');
        const pathLine = document.getElementById('path-line');

        if (maskPathOuter) maskPathOuter.setAttribute('d', pathD);
        if (maskPathInner) maskPathInner.setAttribute('d', pathD);
        if (pathLine) pathLine.setAttribute('d', pathD);

        if (!activeLabel) {
            mapContainer.textContent = '目前沒有可顯示的分類題目';
            return;
        }

        // 吉祥物動畫
        const pangolin = document.createElement('div');
        pangolin.className = 'pangolin';
        pangolin.id = 'pangolin-mascot';
        mapContainer.appendChild(pangolin);

        if (window.lottie) {
            lottie.loadAnimation({
                container: pangolin,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                path: './assets/character/揮手.json'
            });
        }

        function moveMascotTo(levelId) {
            const targetStone = document.getElementById(`stone-${levelId}`);
            if (targetStone) {
                pangolin.style.left = targetStone.style.left;
                pangolin.style.top = targetStone.style.top;
                const xPos = parseFloat(targetStone.style.left);
                pangolin.style.transform = xPos > window.innerWidth / 2 ? 'translate(-130px, -40px) scaleX(-1)' : 'translate(50px, -40px) scaleX(1)';
                
                setTimeout(() => {
                    window.scrollTo({ top: parseFloat(targetStone.style.top) - window.innerHeight / 2, behavior: 'smooth' });
                }, 500);
            }
        }
        
        const targetId = currentUnlockedId || (levelsData.length > 0 ? (levelsData[0].id || levelsData[0].level_id) : null);
        if (targetId) setTimeout(() => moveMascotTo(targetId), 300);
    }

    // Modal 與跳轉
    const modal = document.getElementById('info-modal');
    const closeBtn = document.getElementById('close-modal');
    const startBtn = document.getElementById('start-level-btn');
    let activeLevelData = null;

    function openInfoCard(level, stoneElement) {
        activeLevelData = level;
        const displayNum = level.displayIndex || level.id || level.level_id;
        
        document.getElementById('card-title').innerText = `第 ${displayNum} 關：${level.title}`;
        document.getElementById('card-petals').innerText = level.petals || 0;
        document.getElementById('card-petals-second').innerText = level.pass_crystal || 0;
        document.getElementById('card-petals-third').innerText = level.repeat_pass_fertilizer || 0;
        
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

    if (startBtn) {
        startBtn.addEventListener('click', () => {
            if (activeLevelData) {
                const passId = activeLevelData.id || activeLevelData.level_id;
                const gameParams = new URLSearchParams({
                    level: passId,
                    display: activeLevelData.displayIndex,
                    label: activeLabel
                });
                window.location.href = `game.html?${gameParams}`;
            }
        });
    }

    await fetchAndRenderLabels();
    await loadAndRenderLevels();

    window.addEventListener('resize', () => { renderMap(); });
});
