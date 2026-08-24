// analysis.js
let radarChartInstance = null;
let doughnutChartInstance = null;

document.addEventListener("DOMContentLoaded", async () => {
    const levelSelect = document.getElementById('level-select');
    const summaryEl = document.getElementById('ai-summary');
    const linksContainer = document.getElementById('links-container');
    const chartsWrapper = document.querySelector('.charts-wrapper');

    // =========================================
    // 🌟 1. 初始化下拉選單 (修正認證)
    // =========================================
    async function initDropdown() {
        try {
            const res = await fetch('http://localhost:5000/api/levels', {
                credentials: 'include' // 🔑 必須加上身分驗證
            });

            if (res.status === 401) {
                window.location.replace("login.html");
                return;
            }

            const data = await res.json();
            
            // 防呆：確保 data.levels 存在
            const levels = data.levels || [];
            
            levelSelect.innerHTML = ''; 
            levels.forEach(lvl => {
                const opt = document.createElement('option');
                opt.value = lvl.id;
                opt.textContent = `第 ${lvl.id} 關：${lvl.title}`;
                levelSelect.appendChild(opt);
            });

            const urlParams = new URLSearchParams(window.location.search);
            const initialLevel = urlParams.get('level') || (levels.length > 0 ? levels[0].id : 1);
            levelSelect.value = initialLevel;

            // 同步啟動：分析圖表 + 錯誤時光機
            fetchAndRenderAnalysis(initialLevel);
            fetchAndRenderTimeline(initialLevel); 
        } catch (error) {
            console.error("載入關卡列表失敗", error);
            levelSelect.innerHTML = '<option value="">關卡讀取失敗</option>';
        }
    }

    levelSelect.addEventListener('change', (e) => {
        const selectedLevel = e.target.value;
        window.history.pushState({}, '', `?level=${selectedLevel}`);
        fetchAndRenderAnalysis(selectedLevel);
        fetchAndRenderTimeline(selectedLevel);
    });

    // =========================================
    // 🌟 2. 錯誤時光機渲染邏輯
    // =========================================
    async function fetchAndRenderTimeline(levelId) {
        const listEl = document.getElementById('timeline-list');
        const viewerCode = document.getElementById('viewer-code-content');
        const viewerTime = document.getElementById('viewer-time');
        const viewerStatusTag = document.getElementById('viewer-status-tag');
        const viewerError = document.getElementById('viewer-error-msg');

        if (!listEl) return;
        listEl.innerHTML = '<div style="text-align:center; padding:20px; color:#a88d6c;">啟動時光機中...</div>';

        try {
            const res = await fetch(`http://localhost:5000/api/user/timeline/${levelId}`, {
                credentials: 'include'
            });
            const data = await res.json();

            listEl.innerHTML = '';
            if (!data.timeline || data.timeline.length === 0) {
                listEl.innerHTML = '<div style="text-align:center; padding:20px; color:#a88d6c;">目前尚無挑戰紀錄。</div>';
            
                // 🌟 關鍵修正：清空右側顯示區
                viewerTime.innerText = '--:--:--';
                viewerCode.innerText = '// 目前尚無程式碼紀錄';
                viewerStatusTag.innerText = '無紀錄';
                viewerStatusTag.style.background = '#f3f4f6';
                viewerStatusTag.style.color = '#9ca3af';
                viewerError.innerHTML = '此關卡尚未有任何提交嘗試。';
                viewerError.style.display = 'block';
                return;
            }
            data.timeline.forEach((item, index) => {
                const div = document.createElement('div');
                div.className = `timeline-item ${item.status}`;
                div.innerHTML = `<strong>#${index + 1} 提交</strong><br><small>${item.time}</small>`;

                div.onclick = () => {
                    document.querySelectorAll('.timeline-item').forEach(el => el.classList.remove('active'));
                    div.classList.add('active');

                    viewerTime.innerText = item.time;
                    viewerCode.innerText = item.code || '// 無程式碼紀錄';

                    if (item.status === 'correct') {
                        viewerStatusTag.innerText = '✅ 通關成功';
                        viewerStatusTag.style.color = '#388e3c';
                        viewerStatusTag.style.background = '#e8f5e9';
                        viewerError.style.display = 'none';
                    } else {
                        viewerStatusTag.innerHTML = `<span class="badge error">❌ 挑戰受挫</span>`;
        
                        // 🌟 核心：展示精緻化的錯誤資訊
                        const ref = item.refined || {};
                        viewerError.innerHTML = `
                            <div class="diagnostic-card">
                                <div class="diag-header">
                                    <span class="diag-label">${ref.category || '錯誤'}</span>
                                    <strong>${ref.simplified || '程式碼編譯失敗'}</strong>
                                </div>
                                <div class="diag-body">
                                    <p>💡 <strong>修正建議：</strong>${ref.hint || '請檢查語句結束符號或語法規範。'}</p>
                                </div>
                                </div>
                        `;
                        viewerError.style.display = 'block';
                    }
                };
                listEl.appendChild(div);
            });

            // 預設選中最後一筆最新紀錄
            if (listEl.lastChild) {
                listEl.lastChild.click();
                setTimeout(() => { listEl.scrollTop = listEl.scrollHeight; }, 100);
            }
        } catch (error) {
            console.error("時光機載入失敗", error);
        }
    }

    // =========================================
    // 🌟 3. AI 診斷圖表渲染 (修正認證與銷毀邏輯)
    // =========================================
    async function fetchAndRenderAnalysis(levelId) {

        try {
            const res = await fetch(`http://localhost:5000/api/user/analysis/${levelId}`, {
                credentials: 'include'
            });
            const data = await res.json();

            if (data.status === "no_data") {
                summaryEl.innerText = data.message;
                if(chartsWrapper) chartsWrapper.style.display = 'none'; 
            
                // 🌟 關鍵修正：清空補救教材區
                if (linksContainer) {
                    linksContainer.innerHTML = "<p style='color: #888;'>尚未產生失敗紀錄，無需補救教材。</p>";
                }
                return;
            }

            if(chartsWrapper) {
                chartsWrapper.style.display = 'flex'; 
                chartsWrapper.style.opacity = '1';    
            }
            summaryEl.innerText = data.summary;
            isTextRendered = true;

            // 銷毀舊圖表防止重疊
            let existingRadar = Chart.getChart("radarChart");
            if (existingRadar) existingRadar.destroy();

            let existingDoughnut = Chart.getChart("doughnutChart");
            if (existingDoughnut) existingDoughnut.destroy();

            // 繪製雷達圖
            const radarCtx = document.getElementById('radarChart');
            if (radarCtx) {
                new Chart(radarCtx.getContext('2d'), {
                    type: 'radar',
                    data: {
                        labels: Object.keys(data.radar_skills),
                        datasets: [{
                            label: '當前能力值',
                            data: Object.values(data.radar_skills),
                            backgroundColor: 'rgba(244, 114, 182, 0.4)',
                            borderColor: '#f472b6',
                            borderWidth: 3
                        }]
                    },
                    options: { scales: { r: { suggestedMin: 0, suggestedMax: 100 } } }
                });
            }

            // 繪製甜甜圈圖
            const doughnutCtx = document.getElementById('doughnutChart');
            if (doughnutCtx) {
                new Chart(doughnutCtx.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: Object.keys(data.error_distribution),
                        datasets: [{
                            data: Object.values(data.error_distribution),
                            backgroundColor: ['#ff9a9e', '#a8ff78', '#fcd34d', '#93c5fd', '#c084fc']
                        }]
                    },
                    options: { cutout: '60%' }
                });
            }

            // 教學連結
            if (linksContainer) {
                if (data.trusted_links && data.trusted_links.length > 0) {
                    linksContainer.innerHTML = data.trusted_links.map(link => {
                        let badge = "";
                        let displayTitle = link.title || "參考教材";
                        
                        try { displayTitle = decodeURIComponent(displayTitle); } catch(e){}

                        if (link.url.includes("microsoft.com")) {
                            badge = `<span style="background:#0078D4; color:white; padding:2px 6px; border-radius:4px; font-size:0.75em; margin-right:6px; font-weight:bold;">Microsoft</span>`;
                            if(displayTitle.includes("https://") || displayTitle.length > 40) displayTitle = "Microsoft C/C++ 官方語法參考";
                        } else if (link.url.includes("llvm.org")) {
                            badge = `<span style="background:#5319e7; color:white; padding:2px 6px; border-radius:4px; font-size:0.75em; margin-right:6px; font-weight:bold;">LLVM</span>`;
                            if(displayTitle.includes("https://") || displayTitle.length > 40) displayTitle = "LLVM / Clang 靜態分析文件";
                        } else {
                            badge = `<span style="background:#4b5563; color:white; padding:2px 6px; border-radius:4px; font-size:0.75em; margin-right:6px; font-weight:bold;">教材</span>`;
                        }

                        return `<a href="${link.url}" target="_blank" class="trusted-link" style="display:block; margin-bottom:10px; text-decoration:none; color:#1f2937; transition:0.2s;">
                                   ${badge} <span style="text-decoration:underline;">${displayTitle}</span>
                                </a>`;
                    }).join('');
                } else {
                    linksContainer.innerHTML = "<p style='color: #888;'>無特定補救推薦。</p>";
                }
            }

        } catch (error) {
            console.error("❌ 分析錯誤:", error);
            if (!isTextRendered) summaryEl.innerText = "無法連線至分析中心，請檢查登入狀態。";
        }
    }
    // 🌟 4. 重新強制分析按鈕邏輯
    // =========================================
    const forceAnalyzeBtn = document.getElementById('force-analyze-btn');
    if (forceAnalyzeBtn) {
        forceAnalyzeBtn.addEventListener('click', () => {
            const selectedLevel = levelSelect.value;
            if (selectedLevel) {
                // 給予使用者視覺回饋
                forceAnalyzeBtn.innerText = "分析中...";
                forceAnalyzeBtn.style.opacity = "0.7";
                summaryEl.innerText = "穿山甲助教正在重新翻閱你的程式碼與教材...";
                
                // 重新呼叫分析 API
                fetchAndRenderAnalysis(selectedLevel).then(() => {
                    // 恢復按鈕狀態
                    forceAnalyzeBtn.innerText = "重新強制分析";
                    forceAnalyzeBtn.style.opacity = "1";
                });
            }
        });
    }

    initDropdown();
});