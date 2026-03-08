document.addEventListener("DOMContentLoaded", () => {
            const hole = document.getElementById('hole-1');
            const objectsContainer = document.getElementById('objects');
            
            if (!hole) {
                console.error("找不到地洞元素！");
                return;
            }

            let isTransitioning = false; 

            // 解決瀏覽器返回上一頁時，狀態仍被鎖定 (isTransitioning = true) 的問題
            window.addEventListener('pageshow', (event) => {
                if (event.persisted) {
                    isTransitioning = false;
                }
            });

            // --- 產生背景魔法光點特效 ---
            setInterval(() => {
                if(Math.random() > 0.6) {
                    const particle = document.createElement('div');
                    particle.classList.add('magic-particle');
                    particle.style.left = (window.innerWidth / 2 - 60 + Math.random() * 120) + 'px';
                    particle.style.bottom = (20 + Math.random() * 20) + 'px';
                    particle.style.width = (3 + Math.random() * 4) + 'px';
                    particle.style.height = particle.style.width;
                    particle.style.boxShadow = `0 0 ${Math.random()*5+2}px rgba(255, 235, 59, 0.8)`;
                    objectsContainer.appendChild(particle);
                    
                    setTimeout(() => particle.remove(), 2000);
                }
            }, 300);

            // --- 點擊地洞互動 ---
            hole.addEventListener('click', () => {
                if (isTransitioning) return;
                isTransitioning = true; 

                const holeRect = hole.getBoundingClientRect();
                const targetX = holeRect.left + 50; 

                // 產生進入地洞的魔法光點特效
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
                        objectsContainer.appendChild(p);
                    }, i * 50);
                }

                // 縮短延遲至 200ms，讓光點剛出現就立刻導向關卡，不再卡頓
                setTimeout(() => {
                    window.location.href = 'level_under.html';
                }, 200); 
            });

            // =========================================
            // 樹苗互動視窗與肥料進度條邏輯
            // =========================================
            const saplingTrigger = document.getElementById('sapling-trigger');
            const modalOverlay = document.getElementById('sapling-modal');
            const closeModalBtn = document.getElementById('close-modal-btn');
            const fertilizeBtn = document.getElementById('fertilize-btn');
            const progressFill = document.getElementById('progress-fill');
            const progressText = document.getElementById('progress-text');

            let currentExp = 30; // 初始經驗值
            const maxExp = 100;
            let fertilizerCount = 5; // 新增：初始肥料庫存

            // 更新進度條 UI
            function updateProgressBar() {
                const percentage = Math.min((currentExp / maxExp) * 100, 100);
                progressFill.style.width = percentage + '%';
                progressText.innerText = `${currentExp} / ${maxExp}`;
            }

            // 更新按鈕文字
            function updateFertilizerBtn() {
                fertilizeBtn.innerText = `💧 灌肥料 (庫存: ${fertilizerCount})`;
            }

            // 開啟視窗
            saplingTrigger.addEventListener('click', () => {
                if (isTransitioning) return; // 進入關卡時不可開啟
                updateProgressBar();
                updateFertilizerBtn();
                modalOverlay.classList.add('active');
            });

            // 關閉視窗 (按鈕)
            closeModalBtn.addEventListener('click', () => {
                modalOverlay.classList.remove('active');
            });

            // 關閉視窗 (點擊背景空白處)
            modalOverlay.addEventListener('click', (e) => {
                if (e.target === modalOverlay) {
                    modalOverlay.classList.remove('active');
                }
            });

            // 灌肥料按鈕事件
            fertilizeBtn.addEventListener('click', () => {
                if (fertilizerCount <= 0) {
                    alert('肥料庫存不足囉！請去商店購買。');
                    return;
                }

                if (currentExp >= maxExp) {
                    alert('櫻花樹苗已經吸收足夠的養分，準備長大啦！🌸');
                    return;
                }
                
                // 扣除庫存並增加經驗值
                fertilizerCount--;
                currentExp += 10;
                if(currentExp > maxExp) currentExp = maxExp;
                
                updateProgressBar();
                updateFertilizerBtn();

                // 產生肥料吸收特效 (動態飄浮綠色小光點)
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
            });

        });