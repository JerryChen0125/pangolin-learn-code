// analysis.js

document.addEventListener("DOMContentLoaded", async () => {
    const levelSelect = document.getElementById('level-select');
    const summaryEl = document.getElementById('ai-summary');

    let summaryRequestId = 0;

    function formatSeconds(seconds) {
        if (seconds === null || seconds === undefined) {
            return '尚未通關';
        }

        const total = Math.round(Number(seconds));

        const minutes = Math.floor(total / 60);
        const secs = total % 60;

        return `${minutes}:${String(secs).padStart(2, '0')}`;
    }

    function createComparisonBars(container, title, userValue, groupValue, formatter) {
        const section = document.createElement('div');
        section.className = 'comparison-metric';

        const metricTitle = document.createElement('div');
        metricTitle.className = 'comparison-metric-title';
        metricTitle.textContent = title;

        section.appendChild(metricTitle);

        const numericUser = Number(userValue) || 0;
        const numericGroup = Number(groupValue) || 0;

        const maxValue = Math.max(
            numericUser,
            numericGroup,
            1
        );

        const rows = [
            {
                label: '你',
                value: numericUser,
                display: formatter(userValue),
                type: 'user'
            },
            {
                label: '同關中位數',
                value: numericGroup,
                display: formatter(groupValue),
                type: 'group'
            }
        ];

        rows.forEach(row => {
            const barRow = document.createElement('div');
            barRow.className = 'comparison-bar-row';

            const label = document.createElement('span');
            label.className = 'comparison-bar-label';
            label.textContent = row.label;

            const track = document.createElement('div');
            track.className = 'comparison-bar-track';

            const fill = document.createElement('div');
            fill.className = `comparison-bar-fill ${row.type}`;

            fill.style.width = `${(row.value / maxValue) * 100}%`;

            track.appendChild(fill);

            const value = document.createElement('span');
            value.className = 'comparison-bar-value';
            value.textContent = row.display;

            barRow.append(label, track, value);
            section.appendChild(barRow);
        });

        container.appendChild(section);
    }

    function createErrorComparison(
        container,
        title,
        userValue,
        averageValue
    ) {
        const section = document.createElement('div');
        section.className = 'comparison-metric';

        const metricTitle = document.createElement('div');
        metricTitle.className = 'comparison-metric-title';
        metricTitle.textContent = title;

        section.appendChild(metricTitle);

        const maxValue = Math.max(
            Number(userValue) || 0,
            Number(averageValue) || 0,
            1
        );

        const rows = [
            {
                label: '你',
                value: Number(userValue) || 0,
                display: `${userValue} 次`,
                type: 'user'
            },
            {
                label: '同關平均',
                value: Number(averageValue) || 0,
                display: `${averageValue} 次`,
                type: 'group'
            }
        ];

        rows.forEach(row => {
            const barRow = document.createElement('div');
            barRow.className = 'comparison-bar-row';

            const label = document.createElement('span');
            label.className = 'comparison-bar-label';
            label.textContent = row.label;

            const track = document.createElement('div');
            track.className = 'comparison-bar-track';

            const fill = document.createElement('div');
            fill.className = `comparison-bar-fill ${row.type}`;
            fill.style.width = `${(row.value / maxValue) * 100}%`;

            track.appendChild(fill);

            const value = document.createElement('span');
            value.className = 'comparison-bar-value';
            value.textContent = row.display;

            barRow.append(label, track, value);
            section.appendChild(barRow);
        });

        container.appendChild(section);
    }

    async function fetchAndRenderComparison(levelId) {
        const performanceEl = document.getElementById('performance-chart');
        const errorEl = document.getElementById('error-comparison-chart');

        if (!performanceEl || !errorEl) return;

        performanceEl.textContent = '統計資料載入中...';
        errorEl.textContent = '統計資料載入中...';

        try {
            const res = await fetch(`/api/user/comparison/${levelId}`, {
                credentials: 'include'
            });

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }

            const data = await res.json();

            performanceEl.replaceChildren();
            errorEl.replaceChildren();

            // =========================================
            // 本關表現
            // =========================================
            createComparisonBars(
                performanceEl,
                data.passed
                    ? '通關前嘗試次數'
                    : '目前嘗試次數',
                data.performance.user_attempts,
                data.performance.median_attempts,
                value => `${value} 次`
            );

            if (data.passed) {
                createComparisonBars(
                    performanceEl,
                    '最佳通關時間',
                    data.performance.user_best_time,
                    data.performance.median_best_time,
                    formatSeconds
                );
            } else {
                const message = document.createElement('div');
                message.className = 'comparison-note';
                message.textContent = '通關後即可查看最佳時間比較。';

                performanceEl.appendChild(message);
            }

            // =========================================
            // 錯誤類型
            // =========================================
            const errorTypes = [
                ['編譯錯誤', 'compile_error'],
                ['答案錯誤', 'wrong_answer'],
                ['執行期錯誤', 'runtime_error'],
                ['執行逾時', 'time_limit_exceeded']
            ];

            errorTypes.forEach(([label, key]) => {
                createErrorComparison(
                    errorEl,
                    label,
                    data.errors.user[key],
                    data.errors.average[key]
                );
            });

                    } catch (error) {
                        console.error('比較資料載入失敗:', error);
                        performanceEl.textContent = '暫時無法載入比較資料。';
                        errorEl.textContent = '暫時無法載入比較資料。';
                    }
                }

    // =========================================
    //  1. 初始化下拉選單
    // =========================================
    async function initDropdown() {
        try {
            const res = await fetch('/api/levels', {
                credentials: 'include' // 必須加上身分驗證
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
            fetchAndRenderComparison(initialLevel);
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
        fetchAndRenderComparison(selectedLevel);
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
