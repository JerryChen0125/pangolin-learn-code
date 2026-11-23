// analysis.js

document.addEventListener("DOMContentLoaded", async () => {
    const levelSelect = document.getElementById('level-select');
    const prevLevelBtn = document.getElementById('prev-level');
    const nextLevelBtn = document.getElementById('next-level');
    const summaryEl = document.getElementById('ai-summary');

    let summaryRequestId = 0;
    let comparisonRequestId = 0;

    function formatSeconds(seconds) {
        if (seconds === null || seconds === undefined) {
            return '尚未通關';
        }

        const total = Math.round(Number(seconds));

        const minutes = Math.floor(total / 60);
        const secs = total % 60;

        return `${minutes}:${String(secs).padStart(2, '0')}`;
    }

    // 0 不畫長條；大於 0 但比例很小時至少留 3px，才看得到。
    function barWidth(value, maxValue) {
        const numeric = Number(value) || 0;
        if (numeric <= 0) return '0';
        return `max(3px, ${(numeric / maxValue) * 100}%)`;
    }

    function isMissing(value) {
        return value === null || value === undefined || Number.isNaN(Number(value));
    }

    // rows: [{ label, value, type }]；value 為 null 代表沒有資料，顯示「暫無資料」且不畫長條。
    function createComparisonBars(container, title, rows, formatter) {
        const section = document.createElement('div');
        section.className = 'comparison-metric';

        const metricTitle = document.createElement('div');
        metricTitle.className = 'comparison-metric-title';
        metricTitle.textContent = title;

        section.appendChild(metricTitle);

        const maxValue = Math.max(
            ...rows.map(row => (isMissing(row.value) ? 0 : Number(row.value))),
            1
        );

        rows.forEach(row => {
            const missing = isMissing(row.value);

            const barRow = document.createElement('div');
            barRow.className = 'comparison-bar-row';

            const label = document.createElement('span');
            label.className = 'comparison-bar-label';
            label.textContent = row.label;

            const track = document.createElement('div');
            track.className = 'comparison-bar-track';

            const fill = document.createElement('div');
            fill.className = `comparison-bar-fill ${row.type}`;
            fill.style.width = missing ? '0' : barWidth(row.value, maxValue);

            track.appendChild(fill);

            const value = document.createElement('span');
            value.className = 'comparison-bar-value';
            value.textContent = missing ? '暫無資料' : formatter(row.value);

            barRow.append(label, track, value);
            section.appendChild(barRow);
        });

        container.appendChild(section);
    }

    function createCaption(text) {
        const caption = document.createElement('div');
        caption.className = 'comparison-caption';
        caption.textContent = text;
        return caption;
    }

    // 錯誤類型：一種錯誤只畫一條。
    // 粉色長條 = 你的次數，直線標記 = 同關平均的位置。
    function createErrorBullet(container, row, maxValue) {
        const section = document.createElement('div');
        section.className = 'comparison-metric error-metric';

        const header = document.createElement('div');
        header.className = 'error-metric-header';

        const title = document.createElement('span');
        title.className = 'comparison-metric-title';
        title.textContent = row.label;

        const values = document.createElement('span');
        values.className = 'error-metric-values';

        const userText = document.createElement('strong');
        userText.textContent = `你 ${row.user} 次`;

        const averageText = document.createElement('span');
        averageText.className = 'error-metric-average';
        averageText.textContent = `平均 ${row.average} 次／人`;

        values.append(userText, averageText);
        header.append(title, values);

        const track = document.createElement('div');
        track.className = 'comparison-bar-track has-marker';

        const fill = document.createElement('div');
        fill.className = 'comparison-bar-fill user';
        fill.style.width = barWidth(row.user, maxValue);
        track.appendChild(fill);

        if (row.average > 0) {
            const marker = document.createElement('div');
            marker.className = 'comparison-avg-marker';
            // 平均剛好是最大值時，標記不要凸出長條右端。
            marker.style.left = `min(${(row.average / maxValue) * 100}%, calc(100% - 1.5px))`;
            marker.title = `同關平均 ${row.average} 次／人`;
            track.appendChild(marker);
        }

        section.append(header, track);
        container.appendChild(section);
    }

    async function fetchAndRenderComparison(levelId) {
        const performanceEl = document.getElementById('performance-chart');
        const errorEl = document.getElementById('error-comparison-chart');

        if (!performanceEl || !errorEl) return;

        const requestId = ++comparisonRequestId;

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

            // 快速切換關卡時，忽略舊關卡較晚回來的結果。
            if (requestId !== comparisonRequestId) return;

            performanceEl.replaceChildren();
            errorEl.replaceChildren();

            // =========================================
            // 本關表現
            // =========================================
            const perf = data.performance;
            const timesText = value => `${value} 次`;

            // 中位數只統計「已通關」玩家，未通關時你的數字是目前累積次數，
            // 因此標示清楚比較對象，避免誤以為是同一種指標。
            createComparisonBars(
                performanceEl,
                data.passed ? '通關前嘗試次數' : '目前嘗試次數（尚未通關）',
                [
                    { label: '你', value: perf.user_attempts, type: 'user' },
                    { label: '通關玩家中位數', value: perf.median_attempts, type: 'group' }
                ],
                timesText
            );

            if (data.passed) {
                createComparisonBars(
                    performanceEl,
                    '最佳通關時間',
                    [
                        { label: '你', value: perf.user_best_time, type: 'user' },
                        { label: '通關玩家中位數', value: perf.median_best_time, type: 'group' }
                    ],
                    formatSeconds
                );
            } else {
                const message = document.createElement('div');
                message.className = 'comparison-note';
                message.textContent = '通關後即可查看最佳時間比較。';

                performanceEl.appendChild(message);
            }

            performanceEl.prepend(
                createCaption(`共 ${perf.player_count} 位玩家通關此關・數值越低越好`)
            );

            // =========================================
            // 錯誤類型
            // =========================================
            const errorTypes = [
                ['編譯錯誤', 'compile_error'],
                ['答案錯誤', 'wrong_answer'],
                ['執行期錯誤', 'runtime_error'],
                ['執行逾時', 'time_limit_exceeded']
            ];

            errorEl.append(
                createCaption(`平均值以 ${data.errors.player_count} 位挑戰過此關的玩家計算`)
            );

            const errorRows = errorTypes.map(([label, key]) => ({
                label,
                user: Number(data.errors.user[key]) || 0,
                average: Number(data.errors.average[key]) || 0
            }));

            // 你和其他人都沒遇過的類型收成一行，不另外畫長條。
            const shownRows = errorRows.filter(row => row.user > 0 || row.average > 0);
            const hiddenLabels = errorRows
                .filter(row => row.user === 0 && row.average === 0)
                .map(row => row.label);

            // 所有類型共用同一個比例尺，各列長度才能互相比較。
            const errorMax = Math.max(
                ...shownRows.flatMap(row => [row.user, row.average]),
                1
            );

            shownRows.forEach(row => {
                createErrorBullet(errorEl, row, errorMax);
            });

            if (hiddenLabels.length > 0) {
                const clean = document.createElement('div');
                clean.className = 'comparison-clean';
                clean.textContent = hiddenLabels.length === errorRows.length
                    ? '✨ 這關大家都沒有遇到這些錯誤'
                    : `✨ 你和其他人都沒遇過：${hiddenLabels.join('、')}`;
                errorEl.appendChild(clean);
            }

        } catch (error) {
            console.error('比較資料載入失敗:', error);
            if (requestId !== comparisonRequestId) return;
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
            updateLevelNav();

            // 同步載入：溫馨建議 + 比較 + 錯誤時光機
            fetchAndRenderAnalysis(initialLevel);
            fetchAndRenderComparison(initialLevel);
            fetchAndRenderTimeline(initialLevel);
        } catch (error) {
            console.error("載入關卡列表失敗", error);
            levelSelect.innerHTML = '<option value="">關卡讀取失敗</option>';
        }
    }

    function loadSelectedLevel() {
        const selectedLevel = levelSelect.value;
        window.history.pushState({}, '', `?level=${selectedLevel}`);
        updateLevelNav();
        fetchAndRenderAnalysis(selectedLevel);
        fetchAndRenderComparison(selectedLevel);
        fetchAndRenderTimeline(selectedLevel);
    }

    // 第一關／最後一關時，對應的箭頭停用。
    function updateLevelNav() {
        const index = levelSelect.selectedIndex;
        const count = levelSelect.options.length;
        const hasLevel = index >= 0 && levelSelect.value !== '';
        prevLevelBtn.disabled = !hasLevel || index <= 0;
        nextLevelBtn.disabled = !hasLevel || index >= count - 1;
    }

    // 箭頭只是切換下拉選單的值，之後走和手動選擇相同的流程。
    function stepLevel(offset) {
        const target = levelSelect.selectedIndex + offset;
        if (target < 0 || target >= levelSelect.options.length) return;
        levelSelect.selectedIndex = target;
        loadSelectedLevel();
    }

    levelSelect.addEventListener('change', loadSelectedLevel);
    prevLevelBtn.addEventListener('click', () => stepLevel(-1));
    nextLevelBtn.addEventListener('click', () => stepLevel(1));
    updateLevelNav();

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

                // 提交列表是直式捲動，捲到最底（最新一筆）。
                setTimeout(() => {
                    listEl.scrollTop = listEl.scrollHeight;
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
        const levelIdEl = document.getElementById('display-level-id');
        if (levelIdEl) levelIdEl.textContent = levelId;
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
