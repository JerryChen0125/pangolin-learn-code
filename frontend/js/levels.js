// 🌟 將狗狗動畫變數宣告在最外層全域，解決 Safari 返回上一頁時抓不到變數的問題
let dogTransitionAnimation;

document.addEventListener("DOMContentLoaded", () => {
    // === 1. 轉場動畫淡出 ===
    const transitionLayer = document.getElementById('page-transition');
    if (transitionLayer) {
        // 確保進入頁面時移除遮罩
        setTimeout(() => {
            transitionLayer.classList.remove('transition-active');
        }, 400); 
    }
    
    // 🌟 初始化不開心狗狗動畫 (轉場用 / 精準指向 character 資料夾)
    const dogContainer = document.getElementById('dog-container');
    if (dogContainer) {
        dogTransitionAnimation = lottie.loadAnimation({
            container: dogContainer,
            renderer: 'svg',
            loop: true,
            autoplay: false,
            path: 'assets/character/Untitled file.json' // 🌟 確認路徑正確
        });
    }

    // === 組員新增的邏輯：開始按鈕跳轉轉場 ===
    const startBtn = document.querySelector('a[href="levels.html"]');
    if (startBtn && transitionLayer) {
        startBtn.addEventListener('click', function(e) {
            e.preventDefault(); 
            const targetUrl = this.href;

            // 1. 顯示轉場動畫遮罩
            transitionLayer.classList.add('transition-active');

            // 2. 讓狗狗開始播放並往前跑
            if (dogTransitionAnimation) {
                dogTransitionAnimation.play();
                dogContainer.classList.add('run-dog');
            }

            // 3. 🌟 等待 3 秒 (3000毫秒) 讓穿山甲跑完，再進行網頁跳轉
            setTimeout(() => {
                window.location.href = targetUrl;
            }, 3000); 
        });
    }

    // === 2. 抓取關卡與物件容器 ===
    const hole = document.getElementById('hole-1');
    const objectsContainer = document.getElementById('objects');

    if (!hole) {
        console.error("找不到地洞元素！");
    }

    let isTransitioning = false; 

    // === 4. 產生背景魔法光點特效 ===
    setInterval(() => {
        if(Math.random() > 0.6) {
            const particle = document.createElement('div');
            particle.classList.add('magic-particle');
            
            // 抓取小樹苗容器的位置，以此為發光點的基準
            const saplingContainer = document.querySelector('.sapling-container');
            
            if (saplingContainer) {
                // 動態計算小樹苗在畫面中的確實座標
                const rect = saplingContainer.getBoundingClientRect();
                const saplingBottom = window.innerHeight - rect.bottom; 
                const saplingCenterLeft = rect.left + rect.width / 2;

                // 讓光點在小樹苗周圍產生 (調整 X 軸與 Y 軸的亂數擴散範圍)
                particle.style.left = (saplingCenterLeft - 50 + Math.random() * 100) + 'px';
                particle.style.bottom = (saplingBottom - 10 + Math.random() * 40) + 'px';
            } else {
                // 如果找不到樹苗（防呆機制），則維持原本在畫面正下方中間的設定
                particle.style.left = (window.innerWidth / 2 - 60 + Math.random() * 120) + 'px';
                particle.style.bottom = (20 + Math.random() * 20) + 'px';
            }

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
        }, 3000); 
    };

    if (hole) {
        hole.addEventListener('click', enterLevel);
    }

    if (levelSignpost) {
        levelSignpost.addEventListener('click', enterLevel);
    }

    // =========================================
    // 🌟 定義共用的樹苗動畫渲染函式 (同步更新用)
    // =========================================
    let currentTreeAnimInstance = null; // 儲存當前的動畫實例以便銷毀

    function renderTreeAnimation(treePoints) {
        const saplingLottieContainer = document.getElementById('sapling-lottie-container');
        if (!saplingLottieContainer) return;

        // 依據真實點數切換路徑
        let treeAnimationPath = 'assets/character/tree0.json'; 

        if (treePoints >= 140) {
            treeAnimationPath = 'assets/character/tree8.json';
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

        // ⚠️ 必須先銷毀舊的動畫，否則多個 SVG 會疊加在一起
        if (currentTreeAnimInstance) {
            currentTreeAnimInstance.destroy();
        } else {
            saplingLottieContainer.innerHTML = ''; // 備用的防呆清除
        }

        // 執行 Lottie 動畫渲染並存入實例變數
        currentTreeAnimInstance = lottie.loadAnimation({
            container: saplingLottieContainer, 
            renderer: 'svg',           
            loop: true,                
            autoplay: true,            
            path: treeAnimationPath            
        });
    }

    // =========================================
    // 面板樹苗進度與肥料邏輯 (已移除彈出視窗)
    // =========================================
    const saplingTrigger = document.getElementById('sapling-trigger');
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
                
                // 🌟 初次取得資料後渲染樹苗
                renderTreeAnimation(currentExp);
            }
        } catch (error) {
            console.error('取得樹苗資料失敗', error);
        }
    }
    
    // 初始化呼叫
    fetchTreeData();

    function updateProgressBar() {
        if (!progressFill || !progressText) return;
        
        // 🌟 定義櫻花樹成長的各個里程碑
        const milestones = [0, 1, 3, 8, 15, 25, 45, 80, maxExp];
        let percentage = 0;

        if (currentExp >= maxExp) {
            percentage = 100;
        } else {
            // 將每個區間在視覺上視為等寬 (100% / 8個區間 = 12.5%)
            for (let i = 0; i < milestones.length - 1; i++) {
                if (currentExp >= milestones[i] && currentExp < milestones[i+1]) {
                    const segmentStart = milestones[i];
                    const segmentEnd = milestones[i+1];
                    // 計算在當前「這個小區間」內的真實進度比例
                    const segmentProgress = (currentExp - segmentStart) / (segmentEnd - segmentStart);
                    
                    const segmentWidth = 100 / 8; // 每個視覺區間佔 12.5%
                    // 基礎視覺百分比 + 小區間內的進展
                    percentage = (i * segmentWidth) + (segmentProgress * segmentWidth);
                    break;
                }
            }
        }

        progressFill.style.width = percentage + '%';
        progressText.innerText = `${currentExp} / ${maxExp}`;
    }

    function updateFertilizerBtn() {
        if (!fertilizeBtn) return;
        fertilizeBtn.innerText = `💧 灌肥料 (庫存: ${fertilizerCount})`;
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
            
            // 🌟 核心同步更新：施肥後立即重新渲染樹苗動畫！(現在在背景直接看得到)
            renderTreeAnimation(currentExp);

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
                
                // 若後端請求失敗則退回前端狀態
                fertilizerCount += 1;
                currentExp -= 1;
                updateProgressBar();
                updateFertilizerBtn();
                renderTreeAnimation(currentExp); // 狀態退回時也把動畫退回
            }
        });
    }

    function playFertilizeEffect() {
        if (!objectsContainer) return;
        for(let i=0; i<8; i++) {
            setTimeout(() => {
                const particle = document.createElement('div');
                particle.classList.add('magic-particle'); 
                
                // 🌟 特效改為從小樹苗的周圍產生，而不是正中間
                const saplingContainer = document.querySelector('.sapling-container');
                if(saplingContainer) {
                    const rect = saplingContainer.getBoundingClientRect();
                    const saplingBottom = window.innerHeight - rect.bottom; 
                    const saplingCenterLeft = rect.left + rect.width / 2;
                    particle.style.left = (saplingCenterLeft - 40 + Math.random() * 80) + 'px';
                    particle.style.bottom = (saplingBottom + 20 + Math.random() * 80) + 'px'; 
                }

                particle.style.width = '8px';
                particle.style.height = '8px';
                particle.style.background = '#ff9a9e'; // 特效也改成粉色
                particle.style.boxShadow = '0 0 10px #ff9a9e';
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
        };
    }

    // === 綁定點擊事件 ===
    if (saplingTrigger) {
        saplingTrigger.addEventListener('click', () => {
            // 點擊樹苗時先播放澆水動畫
            playWateringAction();
        });
    }

    // =========================================
    // 🌟 面板摺疊與展開邏輯
    // =========================================
    const questPanel = document.querySelector('.quest-panel');
    const leftToggleBtn = document.getElementById('left-toggle');
    
    if (questPanel && leftToggleBtn) {
        leftToggleBtn.addEventListener('click', () => {
            questPanel.classList.toggle('collapsed');
        });
    }

    const treePanel = document.querySelector('.tree-panel-container');
    const rightToggleBtn = document.getElementById('right-toggle');
    
    if (treePanel && rightToggleBtn) {
        rightToggleBtn.addEventListener('click', () => {
            treePanel.classList.toggle('collapsed');
        });
    }
});

// 解決 Safari 或瀏覽器返回上一頁時，畫面卡在遮罩的問題
window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        isTransitioning = false;
        
        const transitionLayer = document.getElementById('page-transition');
        if (transitionLayer) transitionLayer.classList.remove('transition-active');
        
        const dogContainer = document.getElementById('dog-container');
        if (dogContainer) {
            dogContainer.classList.remove('run-dog'); // 復原狗狗的位置
            
            // 確保可以抓到全域的變數停止動畫
            if(dogTransitionAnimation) {
                dogTransitionAnimation.stop();
            }
        }
    }
});