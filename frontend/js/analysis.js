// 🌟 檢查登入狀態：相容 localStorage 與 sessionStorage
if (!localStorage.getItem("user_id") && !sessionStorage.getItem("userData")) {
    alert("您尚未登入或登入已過期，請先登入！");
    window.location.replace("login.html");
}

let radarChartInstance = null;
let doughnutChartInstance = null;

document.addEventListener("DOMContentLoaded", async () => {
    const levelSelect = document.getElementById('level-select');
    const summaryEl = document.getElementById('ai-summary');
    const linksContainer = document.getElementById('links-container');
    const chartsWrapper = document.querySelector('.charts-wrapper');

    async function initDropdown() {
        try {
            const res = await fetch('http://localhost:5000/api/levels');
            const data = await res.json();
            
            levelSelect.innerHTML = ''; 
            data.levels.forEach(lvl => {
                const opt = document.createElement('option');
                opt.value = lvl.id;
                opt.textContent = `第 ${lvl.id} 關：${lvl.title}`;
                levelSelect.appendChild(opt);
            });

            const urlParams = new URLSearchParams(window.location.search);
            const initialLevel = urlParams.get('level') || (data.levels.length > 0 ? data.levels[0].id : 1);
            levelSelect.value = initialLevel;

            fetchAndRenderAnalysis(initialLevel);
        } catch (error) {
            console.error("載入關卡列表失敗", error);
            levelSelect.innerHTML = '<option value="">關卡讀取失敗</option>';
        }
    }

    levelSelect.addEventListener('change', (e) => {
        const selectedLevel = e.target.value;
        window.history.pushState({}, '', `?level=${selectedLevel}`);
        fetchAndRenderAnalysis(selectedLevel);
    });

    async function fetchAndRenderAnalysis(levelId) {
        summaryEl.innerText = `🔍 正在請 AI 大腦分析第 ${levelId} 關的數據，請稍候...`;
        if(chartsWrapper) chartsWrapper.style.opacity = '0.3'; 
        if(linksContainer) linksContainer.innerHTML = '<p style="color: #888;">分析中...</p>';

        let isTextRendered = false; // 🌟 存檔點：用來記錄文字是否已經成功顯示

        try {
            const res = await fetch(`http://localhost:5000/api/user/analysis/${levelId}`);
            if (!res.ok) throw new Error('API 請求失敗');
            const data = await res.json();

            if (data.status === "no_data") {
                summaryEl.innerText = data.message;
                if(linksContainer) linksContainer.innerHTML = "<p style='color: #888;'>完美通關，不需補救！🎉</p>";
                if(chartsWrapper) chartsWrapper.style.display = 'none'; 
                return;
            }

            // 🌟 1. 成功顯示文字，並紀錄存檔點
            if(chartsWrapper) {
                chartsWrapper.style.display = 'flex'; 
                chartsWrapper.style.opacity = '1';    
            }
            summaryEl.innerText = data.summary;
            isTextRendered = true;

            // ==========================================
            // 🌟 終極殺手鐧：尋找並銷毀殘留的圖表
            // ==========================================
            let existingRadar = Chart.getChart("radarChart"); // 取得畫布上的舊雷達圖
            if (existingRadar) existingRadar.destroy();       // 無情銷毀

            let existingDoughnut = Chart.getChart("doughnutChart"); // 取得舊甜甜圈圖
            if (existingDoughnut) existingDoughnut.destroy();       // 無情銷毀

            // ==========================================
            // 2. 畫新的雷達圖
            // ==========================================
            const radarCtx = document.getElementById('radarChart');
            if (radarCtx) {
                // 這裡不用再存進 radarChartInstance 了，直接 new
                new Chart(radarCtx.getContext('2d'), {
                    type: 'radar',
                    data: {
                        labels: Object.keys(data.radar_skills),
                        datasets: [{
                            label: '當前能力值',
                            data: Object.values(data.radar_skills),
                            backgroundColor: 'rgba(244, 114, 182, 0.4)',
                            borderColor: '#f472b6',
                            pointBackgroundColor: '#d81b60',
                            borderWidth: 3, pointHoverRadius: 6
                        }]
                    },
                    options: { scales: { r: { suggestedMin: 0, suggestedMax: 100 } }, plugins: { legend: { display: false } } }
                });
            }

            // ==========================================
            // 3. 畫新的甜甜圈圖
            // ==========================================
            const doughnutCtx = document.getElementById('doughnutChart');
            if (doughnutCtx) {
                doughnutChartInstance = new Chart(doughnutCtx.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: Object.keys(data.error_distribution),
                        datasets: [{
                            data: Object.values(data.error_distribution),
                            backgroundColor: ['#ff9a9e', '#a8ff78', '#fcd34d', '#93c5fd', '#c084fc'],
                            borderWidth: 2,
                            borderColor: '#fff',
                            hoverOffset: 10
                        }]
                    },
                    options: {
                        plugins: {
                            legend: { position: 'bottom' },
                            // 🌟 核心修正：讓提示框顯示百分比
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        let label = context.label || '';
                                        let value = context.parsed || 0;
                                        return `${label}: ${value}%`; // 加上 % 符號
                                    }
                                }
                            }
                        },
                        cutout: '60%'
                    }
                });
            }

            // 4. 生成教學連結
            if (linksContainer) {
                linksContainer.innerHTML = '';
                if (data.trusted_links && Array.isArray(data.trusted_links) && data.trusted_links.length > 0) {
                    data.trusted_links.forEach(link => {
                        linksContainer.innerHTML += `<a href="${link.url}" target="_blank" class="trusted-link">📖 ${link.title}</a>`;
                    });
                } else {
                    linksContainer.innerHTML = "<p style='color: #888;'>無特定的補救推薦。</p>";
                }
            }

        } catch (error) {
            console.error("❌ 發生隱藏錯誤，請查看詳細原因:", error);
            if(chartsWrapper) chartsWrapper.style.opacity = '1';
            
            // 🌟 核心防護：如果文字還沒顯示（代表連線真的失敗），才顯示警告
            if (!isTextRendered) {
                summaryEl.innerText = "連線到大腦分析中心失敗，請確認後端是否已經啟動！";
            }
        }
    }

    initDropdown();
});