   // === 2. 抓取關卡與物件容器 ===
    const hole = document.getElementById('hole-1');
    const objectsContainer = document.getElementById('objects');
    const sakuraHoleContainer = document.getElementById('sakura-hole-lottie');

    // =========================================
    // 載入櫻花地洞 Lottie
    // =========================================
    if (sakuraHoleContainer) {
        lottie.loadAnimation({
            container: sakuraHoleContainer,
            renderer: 'svg',
            loop: true,
            autoplay: true,
            path: 'assets/character/sakura_hole_complete.json'
        });

        console.log('櫻花地洞載入成功');
        } else {
        console.error('找不到 sakura-hole-lottie 容器');
        }

        if (!hole) {
            console.error("找不到地洞元素！");
        }
        
    // =========================================
    // 載入肥料包 Lottie 商店入口
    // =========================================
    const fertilizerShopEntry =
        document.getElementById('fertilizer-shop-entry');

    const fertilizerShopLottie =
        document.getElementById('fertilizer-shop-lottie');


    if (fertilizerShopLottie) {

        lottie.loadAnimation({
        container: fertilizerShopLottie,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: 'assets/character/fertilizer.json'
    });

    }

    // =========================================
    // 載入佈告欄卷軸 Lottie
    // =========================================
    const noticeScrollEntry =
        document.getElementById('notice-scroll-entry');

    const noticeScrollLottie =
        document.getElementById('notice-scroll-lottie');

    // =========================================
    // 載入登出門牌 Lottie
    // =========================================
    const logoutSignEntry =
        document.getElementById('logout-sign-entry');

    const logoutSignLottie =
        document.getElementById('logout-sign-lottie');

    if (logoutSignLottie) {
        lottie.loadAnimation({
            container: logoutSignLottie,
            renderer: 'svg',
            loop: true,
            autoplay: true,
            path: 'assets/character/logout_sign.json'
        });
    }


    if (noticeScrollLottie) {

        lottie.loadAnimation({
            container: noticeScrollLottie,
            renderer: 'svg',
            loop: true,
            autoplay: true,
            path: 'assets/character/champion.json'
        });

    }


    /* 點擊卷軸 → 排行榜 */
    if (noticeScrollEntry) {

        noticeScrollEntry.addEventListener('click', () => {

            window.location.href = 'leaderboard.html';

        });

    }


    /* 點擊肥料包 → 櫻花商店 */
    if (fertilizerShopEntry) {

        fertilizerShopEntry.addEventListener('click', () => {

            window.location.href = 'shop.html';

    });
    }

    // === 4. 產生背景魔法光點特效 ===
    setInterval(() => {
        if(Math.random() > 0.6) {
            const particle = document.createElement('div');
            particle.classList.add('magic-particle');
            
            // 抓取小樹苗容器的位置，以此為發光點的基準
            const saplingContainer = document.querySelector('.sapling-container');
            
            if (saplingContainer) {
                // 動態計算小樹苗在畫面中的確實座標
                // 粒子與樹苗共用物件層座標，避免鏡頭縮放後再次套用螢幕座標。
                const saplingBottom = objectsContainer.clientHeight - saplingContainer.offsetTop;
                const saplingCenterLeft = saplingContainer.offsetLeft;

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

    const enterLevel = () => {
        window.location.href = 'level_under.html';
    };

    if (hole) {
        hole.addEventListener('click', enterLevel);
    }

    // =========================================
    //  定義共用的樹苗動畫渲染函式 (同步更新用)
    // =========================================
        let currentTreeAnimInstance = null; // 儲存當前的動畫實例以便銷毀
        let currentTreePath = null;         // 記錄目前正在播放的動畫路徑
        let treeRenderVersion = 0;
        let treePreviewStage = null; // 僅管理員面板的本機預覽，不寫入成長值

        async function renderTreeAnimation(treePoints) {
            const saplingLottieContainer = document.getElementById('sapling-lottie-container');
            if (!saplingLottieContainer) return;
            const renderVersion = ++treeRenderVersion;

        // 將所有階段與對應的動畫路徑定義為陣列 (分數由大到小排列)
        const stages = [
            {
                exp: 140,
                path: 'assets/character/tree8.json',
                width: 450,
                height: 450,
                offsetY: 51,
                offsetX: 3
            },
            // tree7：成熟大樹
            {
                exp: 80,
                path: 'assets/character/tree7.json',
                width: 340,
                height: 340,
                offsetY: 21,
                offsetX: 3
            },

            // tree6
            {
                exp: 45,
                path: 'assets/character/tree6.json',
                width: 340,
                height: 340,
                offsetY: 18,
                offsetX: -8
            },

            // tree5
            {
                exp: 25,
                path: 'assets/character/tree5.json',
                width: 380,
                height: 380,
                offsetY: 71,
                offsetX: 3
            },

            // tree4
            {
                exp: 15,
                path: 'assets/character/tree4.json',
                width: 260,
                height: 260,
                offsetY: 47,
                offsetX: 6
            },

            // tree3
            {
                exp: 8,
                path: 'assets/character/tree3.json',
                width: 220,
                height: 220,
                offsetY: 9,
                offsetX: -12
            },

            // tree2
            {
                exp: 3,
                path: 'assets/character/tree2.json',
                width: 180,
                height: 180,
                offsetY: 19,
                offsetX: -1
            },

            // tree1
            {
                exp: 1,
                path: 'assets/character/tree1.json',
                width: 145,
                height: 145,
                offsetY: 18,
                offsetX: 2
            },

            // tree0：剛發芽
            {
                exp: 0,
                path: 'assets/character/tree0.json',
                width: 115,
                height: 115,
                offsetY: 21,
                offsetX: 1
            }
        ];

        let targetStage = stages[stages.length - 1];

        // 由最高階開始往下找，尋找第一個「分數達標」且「檔案存在」的動畫
        for (const stage of stages) {
            if (treePreviewStage !== null
                ? stage.path.endsWith(`/tree${treePreviewStage}.json`)
                : treePoints >= stage.exp) {
                try {
                    // 戳一下檔案看在不在
                    const checkRes = await fetch(stage.path, { method: 'HEAD' });
                    if (checkRes.ok) {
                        targetStage = stage;
                        break;
                    } else {
                        console.warn(`[防呆] 動畫 ${stage.path} 尚未實作，自動降級尋找上一階段...`);
                    }
                } catch (e) {
                    console.warn(`[防呆] 檢查 ${stage.path} 失敗，嘗試降級...`);
                }
            }
        }
        // 快速切換階段時，舊請求不能覆蓋較新的選擇。
        if (renderVersion !== treeRenderVersion) return;
        if (treePreviewStage !== null && !targetStage.path.endsWith(`/tree${treePreviewStage}.json`)) {
            throw new Error('找不到指定階段的樹木動畫');
        }
        const targetPath = targetStage.path;
        
        // 如果算出來的最終路徑，跟現在畫面上播的一模一樣，就不需要重新載入
        if (currentTreePath === targetPath) return;

        console.log(`目前樹苗成長值: ${treePoints}，實際載入動畫: ${targetPath}`);

        // 確定要換動畫了，安全銷毀舊的
        if (currentTreeAnimInstance) {
            currentTreeAnimInstance.destroy();
        } else {
            saplingLottieContainer.innerHTML = ''; 
        }

        saplingLottieContainer.style.width = `${targetStage.width}px`;
        saplingLottieContainer.style.height = `${targetStage.height}px`;

        // 修正不同 JSON 內部透明留白
        saplingLottieContainer.style.top = `${targetStage.offsetY || 0}px`;
        saplingLottieContainer.style.left = `${targetStage.offsetX || 0}px`;
        
        // 執行 Lottie 動畫渲染
        currentTreeAnimInstance = lottie.loadAnimation({
            container: saplingLottieContainer, 
            renderer: 'svg',           
            loop: true,                
            autoplay: true,            
            path: targetPath,
            rendererSettings: {
                preserveAspectRatio: 'xMidYMax meet'
            }            
        });
        
        // 更新目前播放的路徑紀錄
        currentTreePath = targetPath;
    }

    // =========================================
    // 面板樹苗進度與肥料邏輯 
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
            const response = await fetch('/api/user/petals', {
                credentials: 'include' 
            });
            if (response.ok) {
                const data = await response.json();
                currentExp = data.tree_growing || 0;
                fertilizerCount = data.fertilizer || 0;
                
                updateProgressBar();
                updateFertilizerBtn();
                
                //  初次取得資料後渲染樹苗
                renderTreeAnimation(currentExp);
            }
        } catch (error) {
            console.error('取得樹苗資料失敗', error);
        }
    }
    
    // 初始化呼叫
    fetchTreeData();

    // 只向通過後端 admin 驗證的帳號提供外觀測試面板。
    // 預覽狀態留在此頁，與施肥、庫存、通關及真實成長值分離。
    async function initAdminTreePreview() {
        try {
            const response = await fetch('/api/admin/tree-preview', { credentials: 'include' });
            if (!response.ok) return;
            const config = await response.json();
            if (!Array.isArray(config.stages) || config.stages.length !== 9) return;
            const panel = document.createElement('details');
            panel.className = 'tree-admin-panel';
            panel.innerHTML = `
                <summary>樹木外觀調整</summary>
                <div class="tree-admin-body">
                    <p>管理員預覽 · 不影響成長進度</p>
                    <label for="tree-stage-select">成長階段</label>
                    <select id="tree-stage-select">
                        <option value="">跟隨實際成長</option>
                    </select>
                    <label for="tree-scale-input">顯示大小 <output id="tree-scale-value">100%</output></label>
                    <input id="tree-scale-input" type="range" min="50" max="160" value="100" step="5">
                    <button type="button" id="tree-preview-reset">恢復實際狀態</button>
                    <span id="tree-preview-status" role="status"></span>
                </div>`;
            document.querySelector('.scene').append(panel);
            const select = panel.querySelector('#tree-stage-select');
            const scale = panel.querySelector('#tree-scale-input');
            const status = panel.querySelector('#tree-preview-status');
            const volume = document.querySelector('.tree-volume');
            config.stages.forEach(stage => {
                if (!Number.isInteger(stage) || stage < 0 || stage > 8) return;
                const option = document.createElement('option');
                option.value = String(stage);
                option.textContent = `階段 ${stage} · tree${stage}`;
                select.append(option);
            });
            select.addEventListener('change', async () => {
                treePreviewStage = select.value === '' ? null : Number(select.value);
                status.textContent = '載入中…';
                try {
                    await renderTreeAnimation(currentExp);
                    status.textContent = treePreviewStage === null ? '已跟隨實際成長' : `預覽階段 ${treePreviewStage}`;
                } catch (error) {
                    status.textContent = '動畫載入失敗，請重試。';
                    console.error(error);
                }
            });
            scale.addEventListener('input', () => {
                const value = Math.max(50, Math.min(160, Number(scale.value)));
                volume.style.setProperty('--tree-scale', String(value / 100));
                panel.querySelector('#tree-scale-value').textContent = `${value}%`;
            });
            panel.querySelector('#tree-preview-reset').addEventListener('click', async () => {
                select.value = '';
                treePreviewStage = null;
                scale.value = '100';
                volume.style.setProperty('--tree-scale', '1');
                panel.querySelector('#tree-scale-value').textContent = '100%';
                try {
                    await renderTreeAnimation(currentExp);
                    status.textContent = '已恢復實際狀態';
                } catch (error) {
                    status.textContent = '動畫載入失敗，請重試。';
                    console.error(error);
                }
            });
        } catch (error) {
            console.warn('管理員樹木預覽未啟用', error);
        }
    }
    initAdminTreePreview();
    
    function updateProgressBar(animate = false) {
        if (!progressFill || !progressText) return;

        const milestones = [0, 1, 3, 8, 15, 25, 45, 80, maxExp];

        let percentage = 0;

        if (currentExp >= maxExp) {
            percentage = 100;
        } else {
            for (let i = 0; i < milestones.length - 1; i++) {

                if (
                    currentExp >= milestones[i] &&
                    currentExp < milestones[i + 1]
                ) {
                    const segmentStart = milestones[i];
                    const segmentEnd = milestones[i + 1];

                    const segmentProgress =
                        (currentExp - segmentStart) /
                        (segmentEnd - segmentStart);

                    const segmentWidth = 100 / 8;

                    percentage =
                        (i * segmentWidth) +
                        (segmentProgress * segmentWidth);

                    break;
                }
            }
        }

        // 保留原本的非線性里程碑進度
        progressFill.style.width = percentage + '%';

        // 更新實際成長數值
        progressText.innerText =
            `${currentExp} / ${maxExp}`;

        // 初次載入資料時不播放特效
        if (!animate) return;

        const progressTrack =
            progressFill.closest('.hud-exp-track');

        // 重新觸發動畫，支援連續施肥
        progressFill.classList.remove('progress-shine');
        progressTrack?.classList.remove('progress-glow');
        progressText.classList.remove('progress-number-glow');

        void progressFill.offsetWidth;

        progressFill.classList.add('progress-shine');
        progressTrack?.classList.add('progress-glow');
        progressText.classList.add('progress-number-glow');
    }

    function updateFertilizerBtn() {
        if (!fertilizeBtn) return;
        fertilizeBtn.innerText = `💧 施肥（庫存：${fertilizerCount}）`;
    }

    if (fertilizeBtn) {
        fertilizeBtn.addEventListener('click', async () => {
            if (fertilizerCount <= 0) {
                // 防呆機制：如果已經在警告狀態（按鈕被鎖定），就直接忽略，防止連按
                if (fertilizeBtn.disabled) return;

                // 記錄原本的文字
                const originalText = fertilizeBtn.innerText;
                
                // 改變按鈕外觀為紅色警告，並暫時鎖定按鈕
                fertilizeBtn.innerText = '庫存不足！請至商店購買';
                fertilizeBtn.style.background = 'linear-gradient(135deg, #fca5a5, #ef4444)';
                fertilizeBtn.disabled = true; 
                
                // 快速的左右震動特效
                fertilizeBtn.style.transform = 'translateX(-5px)';
                setTimeout(() => fertilizeBtn.style.transform = 'translateX(5px)', 50);
                setTimeout(() => fertilizeBtn.style.transform = 'translateX(-5px)', 100);
                setTimeout(() => fertilizeBtn.style.transform = 'translateX(5px)', 150);
                setTimeout(() => fertilizeBtn.style.transform = 'translateX(0)', 200);

                // 2 秒後恢復原狀並解鎖
                setTimeout(() => {
                    fertilizeBtn.innerText = originalText;
                    fertilizeBtn.style.background = ''; 
                    fertilizeBtn.disabled = false;
                }, 2000);
                
                return;
            }

            if (currentExp >= maxExp) {
                alert('櫻花樹已經吸收足夠的養分，長到最大啦！🌸');
                return;
            }
            
            fertilizerCount -= 1;
            currentExp += 1;

            // 施肥成功時播放進度條動畫
            updateProgressBar(true);
            updateFertilizerBtn();

            // 核心同步更新：施肥後立即重新渲染樹苗動畫！
            renderTreeAnimation(currentExp);
            playFertilizeEffect();

            try {
                const response = await fetch('/api/user/fertilize', {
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
                
                //  特效改為從小樹苗的周圍產生，而不是正中間
                const saplingContainer = document.querySelector('.sapling-container');
                if(saplingContainer) {
                    const saplingBottom = objectsContainer.clientHeight - saplingContainer.offsetTop;
                    const saplingCenterLeft = saplingContainer.offsetLeft;
                    particle.style.left = (saplingCenterLeft - 40 + Math.random() * 80) + 'px';
                    particle.style.bottom = (saplingBottom + 20 + Math.random() * 80) + 'px'; 
                }

                particle.style.width = '8px';
                particle.style.height = '8px';
                particle.style.background = '#ff9a9e'; 
                particle.style.boxShadow = '0 0 10px #ff9a9e';
                particle.style.zIndex = '1001'; 
                objectsContainer.appendChild(particle);
                
                setTimeout(() => particle.remove(), 2000);
            }, i * 60);
        }
    }

    // =========================================
    // HUD 登出按鈕 + 天空飛機共用
    // =========================================

    const logoutBtn = document.getElementById('logout-stone');

        async function handleLogout() {
            try {
                const res = await fetch('/api/logout', {
                method: 'POST',
                credentials: 'include'
            });

            if (res.ok) {

                sessionStorage.removeItem('userData');
                localStorage.removeItem('user_id');
                window.location.replace('index.html');

            } else {
            alert('登出失敗，請稍後再試');
            }

        } catch (error) {
            console.error('登出發生錯誤:', error);
            sessionStorage.removeItem('userData');
            localStorage.removeItem('user_id');
            window.location.replace('index.html');

            }
        }


    // 原本 HUD 的登出按鈕
        if (logoutBtn) {
            logoutBtn.addEventListener('click', handleLogout);
        }
        if (logoutSignEntry) {
            logoutSignEntry.addEventListener('click', handleLogout);
        }
    
    //  HUD 選單收合邏輯
    // =========================================
    const hudToggleBtn = document.getElementById('hud-toggle-btn');
    const gameHud = document.getElementById('game-hud');
    
    if (hudToggleBtn && gameHud) {
        hudToggleBtn.addEventListener('click', () => {
            gameHud.classList.toggle('collapsed');
        });
    }

    // =========================================
    // 載入穿山甲 Lottie JSON 動畫
    // =========================================
    const pangolinLottie = document.getElementById('pangolin-lottie');

    if (pangolinLottie) {

    lottie.loadAnimation({
        container: pangolinLottie,
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: 'assets/character/wmg_water.json'
    });

    // 點擊穿山甲 → 個人資料
    pangolinLottie.addEventListener('click', () => {
        window.location.href = 'profile.html';
    });

    }

    // =========================================
    //  載入澆水壺 Lottie JSON 動畫 (wmg_water.json)
    // =========================================
    const waterContainer = document.getElementById('watering-can-container');
    let waterAnimation;

    if (waterContainer) {
        waterAnimation = lottie.loadAnimation({
            container: waterContainer,
            renderer: 'svg',
            loop: false,       // 澆完一次就停止
            autoplay: false,   // 預設不播放
            path: 'assets/character/wmg_water.json' //  請確認你的 JSON 存放路徑
        });
    }

    // =========================================
    //  觸發澆水動作的函式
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
