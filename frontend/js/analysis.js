// analysis.js

document.addEventListener("DOMContentLoaded", async () => {
    const levelSelect = document.getElementById('level-select');
    const summaryEl = document.getElementById('ai-summary');

    let summaryRequestId = 0;

    // =========================================
    //  1. 初始化下拉選單 (修正認證)
    // =========================================
    async function initDropdown() {
        try {
            const res = await fetch('/api/levels', {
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

            // 同步載入：溫馨建議 + 錯誤時光機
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
    //  2. 錯誤時光機渲染邏輯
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
            const res = await fetch(`/api/user/timeline/${levelId}`, {
                credentials: 'include'
            });
            const data = await res.json();

            listEl.innerHTML = '';
            if (!data.timeline || data.timeline.length === 0) {
                listEl.innerHTML = '<div style="text-align:center; padding:20px; color:#a88d6c;">目前尚無挑戰紀錄。</div>';
            
                //  關鍵修正：清空右側顯示區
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
        
                        //  核心：展示精緻化的錯誤資訊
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
    //  3. 溫馨建議：只顯示文字，不載入能力圖表或補救教材
    // =========================================
    async function fetchAndRenderAnalysis(levelId) {
        const requestId = ++summaryRequestId;
        document.getElementById('display-level-id').textContent = levelId;
        summaryEl.innerText = '穿山甲助教正在回顧你的解題紀錄...';
        try {
            const res = await fetch(`/api/user/analysis/${levelId}`, {
                credentials: 'include'
            });
            if (res.status === 401) {
                window.location.replace('login.html');
                return;
            }
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (requestId !== summaryRequestId) return;
            summaryEl.innerText = data.status === 'no_data' ? data.message : data.summary;
        } catch (error) {
            console.error('溫馨建議載入失敗:', error);
            if (requestId === summaryRequestId) {
                summaryEl.innerText = '暫時無法載入建議，請稍後再試。';
            }
        }
    }

    //  4. 更新文字建議，沒有新失敗紀錄時沿用後端快取
    const forceAnalyzeBtn = document.getElementById('force-analyze-btn');
    if (forceAnalyzeBtn) {
        forceAnalyzeBtn.addEventListener('click', async () => {
            const selectedLevel = levelSelect.value;
            if (!selectedLevel) return;
            forceAnalyzeBtn.disabled = true;
            forceAnalyzeBtn.innerText = '載入中...';
            try {
                await fetchAndRenderAnalysis(selectedLevel);
            } finally {
                forceAnalyzeBtn.disabled = false;
                forceAnalyzeBtn.innerText = '更新建議';
            }
        });
    }

    initDropdown();
});
