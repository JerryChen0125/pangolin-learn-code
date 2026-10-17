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
                viewerError.textContent = '此關卡尚未有任何提交嘗試。';
                viewerError.style.display = 'block';
                return;
            }
            // 後端為「最新 → 最舊」，前端反轉成「最舊 → 最新」方便閱讀闖關歷程。
            const timeline = [...data.timeline].reverse();

            timeline.forEach((item, index) => {
                const div = document.createElement('div');
                div.className = `timeline-item ${item.status}`;

                const title = document.createElement('strong');
                title.textContent = `#${index + 1} 提交`;

                const br = document.createElement('br');

                const time = document.createElement('small');
                time.textContent = item.time;

                div.append(title, br, time);

                div.onclick = () => {
                    document.querySelectorAll('.timeline-item').forEach(el => {
                        el.classList.remove('active');
                    });

                    div.classList.add('active');

                    viewerTime.textContent = item.time;
                    viewerCode.textContent = item.code || '// 無程式碼紀錄';

                    if (item.status === 'correct') {
                        viewerStatusTag.textContent = '✅ 通關成功';
                        viewerStatusTag.style.color = '#388e3c';
                        viewerStatusTag.style.background = '#e8f5e9';

                        viewerError.replaceChildren();
                        viewerError.style.display = 'none';
                    } else {
                        // 狀態標籤改用 DOM 建立，不把資料塞進 innerHTML。
                        viewerStatusTag.replaceChildren();

                        const badge = document.createElement('span');
                        badge.className = 'badge error';
                        badge.textContent = '❌ 挑戰受挫';

                        viewerStatusTag.appendChild(badge);

                        const ref = item.refined || {};

                        // AI 回傳內容全部使用 textContent，避免 HTML 被當成程式碼執行。
                        const card = document.createElement('div');
                        card.className = 'diagnostic-card';

                        const header = document.createElement('div');
                        header.className = 'diag-header';

                        const label = document.createElement('span');
                        label.className = 'diag-label';
                        label.textContent = ref.category || '錯誤';

                        const simplified = document.createElement('strong');
                        simplified.textContent = ref.simplified || '程式執行發生錯誤';

                        header.append(label, simplified);

                        const body = document.createElement('div');
                        body.className = 'diag-body';

                        const hintText = document.createElement('p');
                        hintText.append('💡 ');

                        const hintTitle = document.createElement('strong');
                        hintTitle.textContent = '修正建議：';

                        hintText.append(
                            hintTitle,
                            ref.hint || '請依照判題訊息逐步檢查程式。'
                        );

                        body.appendChild(hintText);
                        card.append(header, body);

                        viewerError.replaceChildren(card);
                        viewerError.style.display = 'block';
                    }
                };

                listEl.appendChild(div);
            });

            // 反轉後最後一筆就是最新紀錄。
            if (listEl.lastChild) {
                listEl.lastChild.click();

                // timeline 是橫向捲動，因此使用 scrollLeft / scrollWidth。
                setTimeout(() => {
                    listEl.scrollLeft = listEl.scrollWidth;
                }, 100);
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


    initDropdown();
});
