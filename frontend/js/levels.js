document.addEventListener("DOMContentLoaded", () => {
    // === 1. 轉場動畫淡出 ===
    const transitionLayer = document.getElementById('page-transition');
    if (transitionLayer) {
        // 給畫面 0.4 秒的緩衝時間載入資源，然後淡出遮罩
        setTimeout(() => {
            transitionLayer.classList.remove('transition-active');
        }, 400); 
    }
    
    // === 2. 抓取關卡與物件容器 ===
    const hole = document.getElementById('hole-1');
    const objectsContainer = document.getElementById('objects');

    if (!hole) {
        console.error("找不到地洞元素！");
    }

    // === 3. 狀態控制與上一頁處理 ===
    let isTransitioning = false; 

    // 解決瀏覽器返回上一頁時，狀態仍被鎖定或遮罩沒關閉的問題
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            isTransitioning = false;
            if (transitionLayer) transitionLayer.classList.remove('transition-active');
        }
    });

    // === 4. 產生背景魔法光點特效 ===
    setInterval(() => {
        if(Math.random() > 0.6) {
            const particle = document.createElement('div');
            particle.classList.add('magic-particle');
            particle.style.left = (window.innerWidth / 2 - 60 + Math.random() * 120) + 'px';
            particle.style.bottom = (20 + Math.random() * 20) + 'px';
            particle.style.width = (3 + Math.random() * 4) + 'px';
            particle.style.height = particle.style.width;
            particle.style.boxShadow = `0 0 ${Math.random()*5+2}px rgba(255, 235, 59, 0.8)`;
            
            if (objectsContainer) {
                objectsContainer.appendChild(particle);
                setTimeout(() => particle.remove(), 2000);
            }
        }
    }, 300);

    // === 5. 點擊地洞與關卡牌互動 ===
    const levelSignpost = document.getElementById('level-signpost'); // 🌟 抓取恢復的關卡告示牌

    // 🌟 將原本的跳轉邏輯抽出來，變成一個共用函式
    const enterLevel = () => {
        if (isTransitioning) return;
        isTransitioning = true; 

        const holeRect = hole.getBoundingClientRect();
        const targetX = holeRect.left + 50; 

        for(let i=0; i<5; i++) {
            setTimeout(() => {
                const p = document.createElement('div');
                p.style.position = 'absolute';
                p.style.left = (targetX - 20 + Math.random()*40) + 'px';
                p.style.bottom = '0px';
                p.style.width = '6px'; p.style.height = '6px';
                p.style.background = '#fcd34d';
                p.style.borderRadius = '50%';
                p.style.animation = 'floatUp 0.8s ease-out forwards';
                if (objectsContainer) objectsContainer.appendChild(p);
            }, i * 50);
        }

        setTimeout(() => {
            window.location.href = 'level_under.html';
        }, 200); 
    };

    if (hole) {
        hole.addEventListener('click', enterLevel);
    }

    // 🌟 讓「關卡告示牌」也綁定跳轉功能
    if (levelSignpost) {
        levelSignpost.addEventListener('click', enterLevel);
    }

    // =========================================
    // 樹苗互動視窗與肥料進度條邏輯 (動態連接資料庫)
    // =========================================
    const saplingTrigger = document.getElementById('sapling-trigger');
    const modalOverlay = document.getElementById('sapling-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const fertilizeBtn = document.getElementById('fertilize-btn');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const saplingSvg = document.querySelector('.sapling svg'); // 抓取樹的 SVG 以便縮放

    let currentExp = 0; 
    const maxExp = 60; // 最終階段改為 60
    let fertilizerCount = 0; 
    
    // 設定 SVG 的過場動畫，讓長大時比較平滑
    if (saplingSvg) {
        saplingSvg.style.transition = 'transform 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        saplingSvg.style.transformOrigin = 'bottom center';
    }

    // 1. 網頁載入時，向後端取得樹的進度與肥料數量
    async function fetchTreeData() {
        try {
            // 注意：請確認你的後端是跑在 5000 還是 8000，如果有換請改這邊
            const response = await fetch('http://localhost:5000/api/levels', {
                credentials: 'include' // 🌟 記得加
            });
            if (response.ok) {
                const data = await response.json();
                currentExp = data.tree_growing || 0;
                fertilizerCount = data.fertilizer || 0;
                
                updateProgressBar();
                updateFertilizerBtn();
                updateTreeVisual(); // 根據經驗值更新樹的大小
            }
        } catch (error) {
            console.error('取得樹苗資料失敗', error);
        }
    }
    
    // 網頁一打開就去撈資料
    fetchTreeData();

    // 更新進度條 UI
    function updateProgressBar() {
        if (!progressFill || !progressText) return;
        const percentage = Math.min((currentExp / maxExp) * 100, 100);
        progressFill.style.width = percentage + '%';
        progressText.innerText = `${currentExp} / ${maxExp}`;
    }

    // 更新按鈕文字
    function updateFertilizerBtn() {
        if (!fertilizeBtn) return;
        fertilizeBtn.innerText = `💧 灌肥料 (庫存: ${fertilizerCount})`;
    }

    // 根據階段更新櫻花樹外觀 (縮放)
    function updateTreeVisual() {
        if (!saplingSvg) return;
        
        // 第一階段(0~9), 第二階段(10~29), 第三階段(30~59), 滿級(60)
        if (currentExp < 10) {
            saplingSvg.style.transform = 'scale(0.6)';
        } else if (currentExp < 30) {
            saplingSvg.style.transform = 'scale(0.85)';
        } else if (currentExp < 60) {
            saplingSvg.style.transform = 'scale(1.1)';
        } else {
            saplingSvg.style.transform = 'scale(1.35)'; // 長到最大！
        }
    }

    // 開啟視窗
    if (saplingTrigger && modalOverlay) {
        saplingTrigger.addEventListener('click', () => {
            if (isTransitioning) return;
            updateProgressBar();
            updateFertilizerBtn();
            modalOverlay.classList.add('active');
        });
    }

    // 關閉視窗
    if (closeModalBtn && modalOverlay) {
        closeModalBtn.addEventListener('click', () => {
            modalOverlay.classList.remove('active');
        });
        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) modalOverlay.classList.remove('active');
        });
    }

    // 2. 灌肥料按鈕事件 (發送更新到後端)
    if (fertilizeBtn) {
        fertilizeBtn.addEventListener('click', async () => {
            if (fertilizerCount <= 0) {
                alert('肥料庫存不足囉！請去商店購買。');
                return;
            }

            if (currentExp >= maxExp) {
                alert('櫻花樹已經吸收足夠的養分，長到最大啦！🌸');
                return;
            }
            
            // 【樂觀更新】先在畫面上產生變化，讓使用者感覺不到延遲
            fertilizerCount -= 1;
            currentExp += 1;
            
            updateProgressBar();
            updateFertilizerBtn();
            updateTreeVisual(); // 如果剛好跨越 10, 30, 60 會觸發長大動畫

            // 產生肥料吸收特效
            playFertilizeEffect();

            // 【打 API 更新資料庫】
            try {
                const response = await fetch('http://localhost:5000/api/user/fertilize', {
                    method: 'POST'
                });
                
                if (!response.ok) {
                    throw new Error('施肥 API 失敗');
                }
            } catch (error) {
                console.error(error);
                alert('哎呀！網路似乎有點問題，肥料沒有成功紀錄喔。');
                
                // 發生錯誤，退回原本的數值 (Rollback)
                fertilizerCount += 1;
                currentExp -= 1;
                updateProgressBar();
                updateFertilizerBtn();
                updateTreeVisual();
            }
        });
    }

    function playFertilizeEffect() {
        if (!objectsContainer) return;
        for(let i=0; i<8; i++) {
            setTimeout(() => {
                const particle = document.createElement('div');
                particle.classList.add('magic-particle'); 
                particle.style.left = (window.innerWidth / 2 - 40 + Math.random() * 80) + 'px';
                particle.style.bottom = (20 + Math.random() * 80) + 'px'; 
                particle.style.width = '8px';
                particle.style.height = '8px';
                particle.style.background = '#81C784'; 
                particle.style.boxShadow = '0 0 10px #81C784';
                particle.style.zIndex = '1001'; 
                objectsContainer.appendChild(particle);
                
                setTimeout(() => particle.remove(), 2000);
            }, i * 60);
        }
    }

    // =========================================
    // 登出邏輯
    // =========================================
    const logoutBtn = document.getElementById('logout-stone'); // 🌟 已修正為綁定新的石頭 ID
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                const res = await fetch('http://localhost:5000/api/logout', { 
                    method: 'POST',
                    credentials: 'include' // 🌟 登出也必須帶上 Cookie，後端才知道要清掉誰的登入狀態
                });
                if (res.ok) {
                    sessionStorage.removeItem('userData'); // 清除前端儲存的登入資訊
                    localStorage.removeItem('user_id');    // 🌟 一併清除 localStorage
                    window.location.href = 'index.html';   // 跳轉回首頁
                } else {
                    alert('登出失敗，請稍後再試');
                }
            } catch (error) {
                console.error('登出發生錯誤:', error);
                sessionStorage.removeItem('userData');
                localStorage.removeItem('user_id');
                window.location.href = 'index.html'; // 就算斷線，也強制讓前端跳回首頁
            }
        });
    }

    // =========================================
    // 🌟 載入穿山甲 Lottie JSON 動畫
    // =========================================
    const pangolinLottie = document.getElementById('pangolin-lottie');
    if (pangolinLottie) {
        lottie.loadAnimation({
            container: pangolinLottie, 
            renderer: 'svg',           
            loop: true,                
            autoplay: true,            
            // 🌟 確保路徑指向 assets 資料夾底下的 pangolin.json
            path: '../assets/Happy_Dog.json' 
        });
    }
});