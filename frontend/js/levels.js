document.addEventListener("DOMContentLoaded", () => {
    // === 1. 轉場動畫淡出 ===
    const transitionLayer = document.getElementById('page-transition');
    if (transitionLayer) {
        // 確保進入頁面時移除遮罩
        setTimeout(() => {
            transitionLayer.classList.remove('transition-active');
        }, 400); 
    }
    
    // 🌟 初始化不開心狗狗動畫 (轉場用)
    const dogContainer = document.getElementById('dog-container');
    let dogTransitionAnimation;
    if (dogContainer) {
        dogTransitionAnimation = lottie.loadAnimation({
            container: dogContainer,
            renderer: 'svg',
            loop: true,
            autoplay: false,
            path: 'assets/character/Happy_Dog.json' // 🌟 確認路徑正確
        });
    }

    // === 2. 抓取關卡與物件容器 ===
    const hole = document.getElementById('hole-1');
    const objectsContainer = document.getElementById('objects');

    if (!hole) {
        console.error("找不到地洞元素！");
    }

    let isTransitioning = false; 

    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            isTransitioning = false;
            if (transitionLayer) transitionLayer.classList.remove('transition-active');
            if (dogContainer) dogContainer.classList.remove('run-dog'); 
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
    const levelSignpost = document.getElementById('level-signpost'); 

    const enterLevel = () => {
        if (isTransitioning) return;
        isTransitioning = true; 

        // 🌟 顯示轉場遮罩並讓狗狗開跑
        if (transitionLayer) {
            transitionLayer.classList.add('transition-active');
        }
        if (dogTransitionAnimation && dogContainer) {
            dogTransitionAnimation.play();
            dogContainer.classList.add('run-dog');
        }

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
        }, 1500); 
    };

    if (hole) {
        hole.addEventListener('click', enterLevel);
    }

    if (levelSignpost) {
        levelSignpost.addEventListener('click', enterLevel);
    }

    // =========================================
    // 樹苗互動視窗與肥料進度條邏輯
    // =========================================
    const saplingTrigger = document.getElementById('sapling-trigger');
    const modalOverlay = document.getElementById('sapling-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const fertilizeBtn = document.getElementById('fertilize-btn');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    const saplingSvg = document.querySelector('.sapling svg'); 

    let currentExp = 0; 
    let fertilizerCount = 0;  
    const maxExp = 140;
    
    if (saplingSvg) {
        saplingSvg.style.transition = 'transform 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        saplingSvg.style.transformOrigin = 'bottom center';
    }

    async function fetchTreeData() {
        try {
            const response = await fetch('http://localhost:5000/api/user/petals', {
                credentials: 'include' 
            });
            if (response.ok) {
                const data = await response.json();
                currentExp = data.tree_growing || 0;
                fertilizerCount = data.fertilizer || 0;
                
                updateProgressBar();
                updateFertilizerBtn();
                updateTreeVisual(); 
            }
        } catch (error) {
            console.error('取得樹苗資料失敗', error);
        }
    }
    
    fetchTreeData();

    function updateProgressBar() {
        if (!progressFill || !progressText) return;
        const percentage = Math.min((currentExp / maxExp) * 100, 100);
        progressFill.style.width = percentage + '%';
        progressText.innerText = `${currentExp} / ${maxExp}`;
    }

    function updateFertilizerBtn() {
        if (!fertilizeBtn) return;
        fertilizeBtn.innerText = `💧 灌肥料 (庫存: ${fertilizerCount})`;
    }

    function updateTreeVisual() {
        if (!saplingSvg) return;
        
        // 🌟 依照你的 8 個成長級距動態調整 SVG 大小 (scale 數值你可以依畫面美感微調)
        if (currentExp < 1) {
            saplingSvg.style.transform = 'scale(0.6)';
        } else if (currentExp < 3) {
            saplingSvg.style.transform = 'scale(0.7)';
        } else if (currentExp < 8) {
            saplingSvg.style.transform = 'scale(0.8)';
        } else if (currentExp < 15) {
            saplingSvg.style.transform = 'scale(0.9)';
        } else if (currentExp < 25) {
            saplingSvg.style.transform = 'scale(1.0)';
        } else if (currentExp < 45) {
            saplingSvg.style.transform = 'scale(1.1)';
        } else if (currentExp < 80) {
            saplingSvg.style.transform = 'scale(1.2)';
        } else if (currentExp < 140) {
            saplingSvg.style.transform = 'scale(1.35)'; 
        } else {
            saplingSvg.style.transform = 'scale(1.5)'; // 140 (含) 以上滿級
        }
    }

    if (saplingTrigger && modalOverlay) {
        saplingTrigger.addEventListener('click', () => {
            if (isTransitioning) return;
            updateProgressBar();
            updateFertilizerBtn();
            modalOverlay.classList.add('active');
        });
    }

    if (closeModalBtn && modalOverlay) {
        closeModalBtn.addEventListener('click', () => {
            modalOverlay.classList.remove('active');
        });
        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) modalOverlay.classList.remove('active');
        });
    }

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
            
            fertilizerCount -= 1;
            currentExp += 1;
            
            updateProgressBar();
            updateFertilizerBtn();
            updateTreeVisual(); 

            playFertilizeEffect();

            try {
                const response = await fetch('http://localhost:5000/api/user/fertilize', {
                    method: 'POST',
                    credentials: 'include'
                });
                
                if (!response.ok) {
                    throw new Error('施肥 API 失敗');
                }
            } catch (error) {
                console.error(error);
                alert('哎呀！網路似乎有點問題，肥料沒有成功紀錄喔。');
                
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

    const logoutBtn = document.getElementById('logout-stone'); 
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                const res = await fetch('http://localhost:5000/api/logout', { 
                    method: 'POST',
                    credentials: 'include' 
                });
                if (res.ok) {
                    sessionStorage.removeItem('userData'); 
                    localStorage.removeItem('user_id');    
                    window.location.href = 'index.html';   
                } else {
                    alert('登出失敗，請稍後再試');
                }
            } catch (error) {
                console.error('登出發生錯誤:', error);
                sessionStorage.removeItem('userData');
                localStorage.removeItem('user_id');
                window.location.href = 'index.html'; 
            }
        });
    }

    // =========================================
    // 🌟 載入穿山甲 Lottie JSON 動畫 (修正路徑)
    // =========================================
    const pangolinLottie = document.getElementById('pangolin-lottie');
    if (pangolinLottie) {
        lottie.loadAnimation({
            container: pangolinLottie, 
            renderer: 'svg',           
            loop: true,                
            autoplay: true,            
            path: 'assets/character/wmg_water.json' // 🌟 確認路徑正確
        });
    }

    // =========================================
    // 🌟 載入小樹苗 Lottie JSON 動畫 (連接資料庫)
    // =========================================
    async function loadSaplingAnimation() {
        const saplingLottieContainer = document.getElementById('sapling-lottie-container');
        if (!saplingLottieContainer) return;

        try {
            // 1. 向後端請求使用者的資源狀態 (記得帶上 credentials 以通過 user_id 驗證)
            const response = await fetch('http://localhost:5000/api/user/petals', {
                method: 'GET',
                credentials: 'include' 
            });

            let treePoints = 0;
            if (response.ok) {
                const userData = await response.json();
                // 🌟 從資料庫取得真實的樹苗成長階段
                treePoints = userData.tree_growing; 
                
                // 如果你的 UI 上有顯示肥料數量的地方，也可以在這裡順便更新
                // document.getElementById('你的肥料數量ID').textContent = userData.fertilizer;
            }

            // 2. 依據真實點數切換路徑：1點變 tree1.json，3點變 tree2.json等
            let treeAnimationPath = 'assets/character/tree0.json'; 

            if (treePoints >= 140) {
                treeAnimationPath = 'assets/character/tree8.json'; // 假設你未來有 tree8.json
            } else if (treePoints >= 80) {
                treeAnimationPath = 'assets/character/tree7.json'; 
            } else if (treePoints >= 45) {
                treeAnimationPath = 'assets/character/tree6.json'; 
            } else if (treePoints >= 25) {
                treeAnimationPath = 'assets/character/tree5.json'; 
            } else if (treePoints >= 15) {
                treeAnimationPath = 'assets/character/tree4.json'; 
            } else if (treePoints >= 8) {
                treeAnimationPath = 'assets/character/tree3.json'; 
            } else if (treePoints >= 3) {
                treeAnimationPath = 'assets/character/tree2.json';
            } else if (treePoints >= 1) {
                treeAnimationPath = 'assets/character/tree1.json';
            }

            console.log(`目前樹苗成長值為: ${treePoints}，準備載入動畫: ${treeAnimationPath}`);

            // 3. 執行 Lottie 動畫渲染
            lottie.loadAnimation({
                container: saplingLottieContainer, 
                renderer: 'svg',           
                loop: true,                
                autoplay: true,            
                path: treeAnimationPath            
            });

        } catch (error) {
            console.error('獲取樹苗狀態失敗:', error);
        }
    }

    // 執行載入動畫的函數
    loadSaplingAnimation();

    // =========================================
    // 🌟 載入澆水壺 Lottie JSON 動畫 (wmg_water.json)
    // =========================================
    const waterContainer = document.getElementById('watering-can-container');
    let waterAnimation;

    if (waterContainer) {
        waterAnimation = lottie.loadAnimation({
            container: waterContainer,
            renderer: 'svg',
            loop: false,       // 澆完一次就停止
            autoplay: false,   // 預設不播放
            path: 'assets/character/wmg_water.json' // 🌟 請確認你的 JSON 存放路徑
        });
    }

    // =========================================
    // 🌟 觸發澆水動作的函式
    // =========================================
    async function playWateringAction() {
        if (!waterAnimation || !waterContainer) return;

        // 1. 顯示容器
        waterContainer.style.display = 'block';
        
        // 2. 回到動畫第一幀並播放
        waterAnimation.goToAndPlay(0, true);

        // 3. 監聽動畫結束事件
        waterAnimation.onComplete = () => {
            // 動畫播完後隱藏
            waterContainer.style.display = 'none';
            console.log("澆水完成！");
            
            // 這裡可以觸發原本長大或彈出視窗的邏輯
            // openSaplingModal(); 
        };
    }

    // === 綁定點擊事件 ===
    // ⚠️ 這裡的 const saplingTrigger... 整行刪除，因為上面第 125 行已經宣告過了！
    if (saplingTrigger) {
        saplingTrigger.addEventListener('click', () => {
            // 點擊樹苗時先播放澆水動畫
            playWateringAction();
        });
    }
}); 