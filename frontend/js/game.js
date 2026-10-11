document.addEventListener("DOMContentLoaded", async () => {
    const protocol =
        window.location.protocol === 'https:'
            ? 'wss:'
            : 'ws:';

    const ws = new WebSocket(
        `${protocol}//${window.location.host}/ws`
    );

    ws.onopen = () => {
        console.log('WebSocket 已驗證並連線');
    };

    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.type === "scaffold_result") {
            console.log("收到 AI 深度思考結果");
            finishAIAnalysis(data.payload);

        } else if (data.type === "proactive_help") {
            console.log(
                "[系統介入] 收到 AI 主動關懷",
                data.data
            );

            triggerProactiveHelp(data.data);
        }
    };

    ws.onclose = (event) => {
        if (event.code === 1008) {
            console.warn(
                'WebSocket 驗證失敗或登入已過期'
            );
        }
    };
    // ==========================================
    // 主動介入機制：強制彈出對話框
    // ==========================================
function triggerProactiveHelp(aiData) {
        // 取消掉 1.5 秒後預定彈出的常規報錯畫面！
        clearTimeout(guidanceTimeout);

        const galOverlay = document.getElementById('galgame-overlay');
        
        // 1. 強制打開對話框
        if (galOverlay && !galOverlay.classList.contains('active')) {
            galOverlay.classList.add('active');
        }

        // 2. 組合前言文字
        const proactivePrefix = "<strong style='color:#e07a9a;'>【穿山甲的緊急關心】</strong><br>我看你連續失敗了好幾次！<br>我們來看看這個觀念好嗎？<br><br>";
        const finalQuestion = proactivePrefix + (aiData.question || "跟我一起複習一下吧！");
        
        //  3. 翻譯蒟蒻：把 AST 的 options 轉換成畫按鈕需要的 choices
        let formattedChoices = [];
        if (aiData.options && Array.isArray(aiData.options)) {
            formattedChoices = aiData.options.map((opt, index) => ({
                text: opt,
                is_correct: index === aiData.correct_index,
                feedback: index === aiData.correct_index 
                    ? "答對了！🎉<br><br>" + (aiData.hint || "") 
                    : "哎呀，好像不太對喔！再想想看！<br><br>" + (aiData.hint || "")
            }));
        }

        const modifiedData = {
            ...aiData,
            question: finalQuestion,
            choices: formattedChoices 
        };

        // 4. 呼叫你寫好的渲染函數
        if (typeof renderScaffoldChoices === 'function') {
            renderScaffoldChoices(modifiedData);
        } else {
            const dialogText = document.getElementById('dialog-text');
            const dialogChoices = document.getElementById('dialog-choices');
            if (dialogText) {
                dialogText.innerHTML = sanitizeChatHTML(finalQuestion);
            }
            if(dialogChoices) dialogChoices.innerHTML = `<button class="choice-btn" onclick="document.getElementById('galgame-overlay').classList.remove('active')">好的，謝謝你！</button>`;
        }
    }

    const urlParams = new URLSearchParams(window.location.search);
    const currentLevelId = urlParams.get('level') || 1;
    // 題號只用於顯示；API 與作答紀錄仍使用資料庫 ID。
    const displayParam = urlParams.get('display') || '';
    const displayNumber = Number(displayParam);
    const displayLevelNumber = /^\d+$/.test(displayParam) &&
        Number.isSafeInteger(displayNumber) && displayNumber > 0
        ? displayNumber : null;
    const currentLabel = urlParams.get('label');
    const levelSelectionUrl = currentLabel
        ? `level_under.html?${new URLSearchParams({ label: currentLabel })}`
        : 'level_under.html';
    const backLink = document.querySelector('a[href="level_under.html"]');
    if (backLink) backLink.href = levelSelectionUrl;
    
    const codeKey = `pangolin_code_level_${currentLevelId}`;
    const chatKey = `pangolin_chat_level_${currentLevelId}`;

    const safeGet = (k) => { try { return localStorage.getItem(k); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e) {} };
    const escapeHTML = (str) => str ? str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";

    Object.keys(localStorage).forEach(key => {
        if (key.startsWith('pangolin_code_level_') && key !== codeKey) localStorage.removeItem(key);
        //if (key.startsWith('pangolin_chat_level_') && key !== chatKey) localStorage.removeItem(key);
    });

    let isLevelPassed = false;
    const levelStartTime = Date.now();
    let idleTimeout;
    let currentMarkers = []; 
    let lintTimeout; //  即時檢查的計時器
    let aiDetectTimeout;
    let guidanceTimeout;
    let currentLevelInputData = "";//  用來儲存當前關卡的真實測資

    // ==========================================
    // 1. 初始化 Ace Editor 與 即時偵錯 (Debounce)
    // ==========================================
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome");
    editor.session.setMode("ace/mode/c_cpp");

    // 【開啟自動完成與即時提示功能
    editor.setOptions({
        enableBasicAutocompletion: true, // 啟用基本自動完成
        enableSnippets: true,            // 啟用程式碼片段
        enableLiveAutocompletion: true   // 啟用即時自動完成 (邊打邊跳出提示)
    });

    editor.setValue(safeGet(codeKey) || `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`, 1);
    
    const aiDetectSwitch = document.getElementById('ai-detect-switch'); // 抓取開關元素

    // 取消空白鍵的預設觸發行為
    if (aiDetectSwitch) {
        // 1. 滑鼠點擊後立刻移除焦點，讓後續的空白鍵不會誤觸
        aiDetectSwitch.addEventListener('click', function() {
            this.blur(); 
        });

        // 2. 更徹底的防護：直接攔截在這個按鈕上按下的空白鍵
        aiDetectSwitch.addEventListener('keydown', function(e) {
            if (e.key === ' ' || e.code === 'Space') {
                e.preventDefault(); // 阻止瀏覽器預設的切換行為
            }
        });
    }
    // ==========================================
    // 右上角玻璃控制列
    // ==========================================

    const topControlGroup = document.getElementById('top-control-group');
    const topJudgeBtn = document.getElementById('btn-play');
    const topSettingsBtn = document.getElementById('settings-btn');

    if (topControlGroup) {
    
    // 一開始不選任何按鈕
    topControlGroup.removeAttribute('data-active');

    // 執行判題
    topJudgeBtn?.addEventListener('click', () => {
        topControlGroup.dataset.active = 'judge';
    });

    // AI 即時偵測
    aiDetectSwitch?.addEventListener('change', () => {
        topControlGroup.dataset.active = 'ai';
    });

    // 系統設定
    topSettingsBtn?.addEventListener('click', () => {
        topControlGroup.dataset.active = 'settings';
    });

    }
    
    editor.session.on('change', () => {
        if (!isLevelPassed) safeSet(codeKey, editor.getValue());
        resetIdleTimer();

        clearTimeout(lintTimeout);
        clearTimeout(aiDetectTimeout);

        // 核心 1：停止輸入 1.5 秒後執行 GCC 檢查
        lintTimeout = setTimeout(() => {
            const code = editor.getValue();
            if (!code || isLevelPassed) return;

            fetch('/api/lint', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ code: code })
            })
            .then(res => res.json())
            .then(data => {
                if (data.status === 'error' && data.error_message) {
                    updateEditorDiagnostics(data.error_message);
                } else {
                    updateEditorDiagnostics("");
                }
            })
            .catch(err => console.log("GCC 檢測連線中...", err));

            // 核心 2：額外等待 2 秒，總計停止輸入 3.5 秒後執行 AI 偵錯
            if (aiDetectSwitch && aiDetectSwitch.checked) {
                aiDetectTimeout = setTimeout(() => {
                    // 避免分析已經修改的程式碼
                    if (
                        !aiDetectSwitch.checked ||
                        editor.getValue() !== code ||
                        isLevelPassed
                    ) return;

                    const aiDetectBox = document.getElementById('tab-ai-detect');
                    if (!aiDetectBox) return;

                    aiDetectBox.innerHTML =
                        "<p style='color: #888; padding: 15px;'>穿山甲正在掃描程式碼...</p>";

                    fetch('/api/ai-detect', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                            code: code,
                            level_id: parseInt(currentLevelId, 10)
                        })
                    })
                    .then(res => res.json())
                    .then(data => {
                        // 避免舊的 AI 偵測結果覆蓋目前的程式碼
                        if (
                            editor.getValue() !== code ||
                            !aiDetectSwitch.checked ||
                            isLevelPassed
                        ) return;

                        if (data.ok) {
                            const aiData = data.data;

                            if (!aiData.has_issue) {
                                // 未發現問題：顯示鼓勵框
                                aiDetectBox.innerHTML = `
                                    <div style="padding: 15px; border-radius: 10px; background-color: #f0fdf4; border: 1px solid #bbf7d0; margin: 15px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
                                        <h4 style="color: #166534; margin-bottom: 8px; font-size: 1.1rem;">✨ 邏輯完美！</h4>
                                        <p style="color: #15803d; margin: 0; line-height: 1.5;">${escapeHTML(aiData.praise)}</p>
                                    </div>
                                `;
                            } else {
                                // 發現問題：產生分析卡片
                                let issuesHtml = aiData.issues.map(issue => `
                                    <div style="padding: 15px; border-radius: 10px; background-color: #fff1f2; border: 1px solid #fecdd3; margin: 15px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
                                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                                            <span style="background: #e11d48; color: white; padding: 4px 10px; border-radius: 6px; font-size: 0.85rem; font-weight: bold; letter-spacing: 0.5px;">
                                                ${escapeHTML(issue.issue_type)}
                                            </span>
                                            <span style="font-size: 0.8rem; color: #9f1239; font-weight: bold; opacity: 0.8;">
                                                信心度: ${issue.confidence}%
                                            </span>
                                        </div>

                                        <pre style="background: #ffe4e6; color: #be123c; padding: 10px; border-radius: 6px; font-family: 'Courier New', monospace; font-size: 0.95rem; overflow-x: auto; margin-bottom: 12px; border-left: 4px solid #fb7185;">${escapeHTML(issue.code_snippet)}</pre>

                                        <p style="color: #881337; font-size: 0.95rem; margin-bottom: 12px; line-height: 1.6;">
                                            <strong>🔍 發生了什麼事：</strong><br>
                                            ${escapeHTML(issue.reason)}
                                        </p>

                                        <div style="background: white; border-left: 4px solid #f43f5e; padding: 12px; border-radius: 4px; box-shadow: 0 2px 4px rgba(225, 29, 72, 0.1);">
                                            <p style="color: #e11d48; font-size: 0.95rem; margin: 0; line-height: 1.6;">
                                                <strong>💡 穿山甲的提示：</strong><br>
                                                ${escapeHTML(issue.hint)}
                                            </p>
                                        </div>
                                    </div>
                                `).join('');

                                aiDetectBox.innerHTML = `
                                    <div style="padding-top: 10px;">
                                        <p style="color: #64748b; font-size: 0.95rem; margin: 0 15px; font-weight: bold;">
                                            掃描完畢，發現了 ${aiData.issues.length} 個可以改進的地方：
                                        </p>
                                        ${issuesHtml}
                                    </div>
                                `;
                            }
                        } else if (data.error) {
                            aiDetectBox.innerHTML =
                                `<p style='color: #ef4444; padding: 15px; font-weight: bold;'>❌ ${escapeHTML(data.error)}</p>`;
                        }
                    })
                    .catch(err => {
                        console.log("偵測流程發生錯誤:", err);

                        if (
                            editor.getValue() !== code ||
                            !aiDetectSwitch.checked ||
                            isLevelPassed
                        ) return;

                        aiDetectBox.innerHTML = "<p>❌ 伺服器連線失敗</p>";
                    });

                }, 1500); // 結束 AI 計時器
            }

        }, 1500); // 結束 GCC 計時器
    }); // 結束編輯器 change 事件

    // ==========================================
    // 2. 標註錯誤函數
    // ==========================================
    function updateEditorDiagnostics(rawError) {
        const session = editor.getSession();
        session.clearAnnotations();
        currentMarkers.forEach(m => session.removeMarker(m));
        currentMarkers = [];

        if (!rawError) return;

        //  放寬正則表達式，不再鎖死 main.c，只要有「行號:列號: error」就抓！
        const errorPattern = /.*?:(\d+):(\d+):\s+(error|warning):\s+(.*)/g;
        let match;
        const annotations = [];
        const Range = ace.require("ace/range").Range;

        while ((match = errorPattern.exec(rawError)) !== null) {
            const row = parseInt(match[1], 10) - 1;
            const column = parseInt(match[2], 10);
            const type = match[3];
            const text = match[4].trim();

            annotations.push({
                row: row,
                column: column - 1 > 0 ? column - 1 : 0,
                text: `[提示] ${text}`,
                type: type === 'warning' ? 'warning' : 'error' 
            });

            const markerRange = new Range(row, 0, row, 200); 
            const marker = session.addMarker(markerRange, type === 'warning' ? "ace_warning-line" : "ace_error-line", "fullLine");
            currentMarkers.push(marker);
        }
        session.setAnnotations(annotations);
    }

    // ==========================================
    // 3. 載入題目資訊 (如果這步失敗，代表後端沒開)
    // ==========================================
    fetch(`/api/levels/${currentLevelId}`, {
    credentials: 'include' //  GET 請求也需要放第二個參數把 Cookie 帶上
    })
    .then(res => res.json())
    .then(data => {
        //  檢查 data 是否存在且直接包含 level_id 
        if (data && data.level_id) {
            // 1. 更新標題 (直接用 data.xxx，不要用 data.level.xxx)
            const titleEl = document.querySelector('.level-title');
            const levelTitle = displayLevelNumber
                ? `第 ${displayLevelNumber} 關 - ${data.title}`
                : data.title;
            if (titleEl) titleEl.textContent = levelTitle;
            document.title = `${levelTitle} - 穿山甲 C 語言教學`;
            
            // 2. 更新題目描述
            const descArea = document.getElementById('level-description');
            if (descArea) {
                descArea.innerHTML = `
                    <h3 style="color: #6f513c; margin-bottom: 10px;">
                    <span style="
                        background: linear-gradient(
                        transparent 55%,
                        rgba(226, 198, 163, 0.65) 55%
                    );
                padding: 0 3px;
                ">${data.title}</span>
                </h3>
                    <p style="line-height: 1.6;">${data.description}</p>
                `;
            }

            // 3. 更新分離後的「輸入/輸出說明」
            const inputDescArea = document.getElementById('input-desc-text');
            if (inputDescArea) inputDescArea.innerHTML = data.input_description || "本題無特定輸入要求。";

            const outputDescArea = document.getElementById('output-desc-text');
            if (outputDescArea) outputDescArea.innerHTML = data.output_description || "請參考題目描述。";

            // 4. 更新範例區塊
            let exampleHtml = "";
            if (data.examples && Array.isArray(data.examples) && data.examples.length > 0) {
                
                //  關鍵淨化：
                // 1. .replace(/　/g, ' ') -> 把所有全形空白替換成半形空白
                // 2. .trim() -> 去除前後多餘空白
                // 3. + "\n" -> 強制加上換行符號，確保 scanf 順利吞下最後一個數字
                currentLevelInputData = data.examples[0].input_data.replace(/　/g, ' ').trim() + "\n";

                exampleHtml = `
                    <hr style="margin: 15px 0; border: 0; border-top: 1px solid var(--border-light);">
                    <h4 style="margin-bottom: 10px;">📋 範例輸入/輸出：</h4>
                    <pre style="background: var(--pre-bg); color: var(--pre-text); padding: 15px; border-radius: 8px; font-family: monospace; white-space: pre-wrap;">${data.examples.map(ex => `輸入：\n${ex.input_data}\n\n輸出：\n${ex.output_data}`).join('\n\n---\n\n')}</pre>
                `;
            } else {
                currentLevelInputData = "";
            }
            if (descArea) descArea.innerHTML += exampleHtml;

            // 5. 迴圈關卡判斷
            const textToCheck = (data.title + data.description).toLowerCase();
            const isLoopLevel = textToCheck.includes("迴圈") || textToCheck.includes("for") || textToCheck.includes("while");
            const visualizerTabBtn = document.querySelector('[data-target="tab-visualizer"]');
            if (visualizerTabBtn) visualizerTabBtn.style.display = isLoopLevel ? "inline-block" : "none";
        }
    })
    .catch(err => {
        console.error("載入失敗:", err);
    });

    // ==========================================
    // 4. Lottie 動畫與閒置偵測
    // ==========================================
    const lp = './assets/character/Happy_Dog.json';
    const corner = document.getElementById('corner-mascot');
    if (corner) lottie.loadAnimation({ container: corner, renderer: 'svg', loop: true, autoplay: true, path: lp });
    
    const galmascot = document.getElementById('galgame-mascot');
    let galAnim;
    if (galmascot) galAnim = lottie.loadAnimation({ container: galmascot, renderer: 'svg', loop: true, autoplay: true, path: lp });

    // 取得閒置開關的設定狀態（預設為開啟）
    const idlePrefKey = 'pangolin_idle_guidance_enabled';
    let isIdleGuidanceEnabled = safeGet(idlePrefKey) !== 'false';
    const idleGuidanceSwitch = document.getElementById('idle-guidance-switch');

    if (idleGuidanceSwitch) {
        idleGuidanceSwitch.checked = isIdleGuidanceEnabled;
        
        // 綁定點擊事件，切換時立刻儲存玩家偏好，並決定是否重啟計時器
        idleGuidanceSwitch.addEventListener('change', (e) => {
            isIdleGuidanceEnabled = e.target.checked;
            safeSet(idlePrefKey, isIdleGuidanceEnabled);
            
            if (isIdleGuidanceEnabled) {
                resetIdleTimer(); // 開啟時立刻重啟計時
            } else {
                clearTimeout(idleTimeout); // 關閉時直接清除目前的倒數
            }
        });

        // 避免按下空白鍵誤觸開關 
        idleGuidanceSwitch.addEventListener('click', function() { this.blur(); });
        idleGuidanceSwitch.addEventListener('keydown', function(e) {
            if (e.key === ' ' || e.code === 'Space') e.preventDefault();
        });
    }

    function triggerIdleGuidance() {
        const galOverlay = document.getElementById('galgame-overlay');
        if (isLevelPassed || (galOverlay && galOverlay.classList.contains('active'))) return;

        openDialog();
        updateDialog(
            "我看你盯著螢幕好一段時間了，是不是遇到困難了呢？<br>需要我幫你看一下目前的程式碼嗎？",
            [
                { text: "好，我需要幫助！", type: "yes", onClick: () => startAIAnalysisWithProgress() },
                { text: "沒事，我還在思考中", type: "no", onClick: () => closeDialog() }
            ]
        );
    }

    function resetIdleTimer() {
        clearTimeout(idleTimeout);
        // 必須在開關為 True 時才啟動計時器
        if (!isLevelPassed && isIdleGuidanceEnabled) {
            idleTimeout = setTimeout(triggerIdleGuidance, 90000); 
        }
    }
    resetIdleTimer();

    // ==========================================
    // 5. 動態對話引擎
    // ==========================================
    const galOverlay = document.getElementById('galgame-overlay');
    const dialogText = document.getElementById('dialog-text');
    const dialogChoices = document.querySelector('.dialog-choices');

    function updateDialog(text, choices, isQuiz = false) {
        if (!dialogText || !dialogChoices) return;

        // 只有 AI 選擇題才啟用左右雙欄
        galOverlay
            ?.querySelector('.galgame-dialog')
            ?.classList.toggle('quiz-layout', isQuiz);

        dialogText.innerHTML = sanitizeChatHTML(text);
        dialogChoices.innerHTML = '';

        choices.forEach(choice => {
            const btn = document.createElement('button');
            btn.className = 'choice-btn unified-btn';
            btn.textContent = choice.text;
            btn.onclick = choice.onClick;
            dialogChoices.appendChild(btn);
        });
    }

    function closeDialog() {
        if (galOverlay) galOverlay.classList.remove('active');
        resetIdleTimer();
    }
    document.getElementById('close-dialog-btn')?.addEventListener('click', closeDialog);

    function openDialog() {
        if (galOverlay) galOverlay.classList.add('active');
        if (galAnim) setTimeout(() => { galAnim.resize(); galAnim.goToAndPlay(0); }, 50);
        clearTimeout(idleTimeout);
    }

    function triggerGuidance() {
        openDialog();
        if (currentRawError && currentRawError.trim() !== "") {
            updateDialog("我看你的程式碼好像噴錯了喔！<br>別灰心，需要我一步步引導你找出問題嗎？", [
                { text: "好啊，拜託你了！", type: "yes", onClick: () => startAIAnalysisWithProgress() },
                { text: "先不用，我想自己抓蟲", type: "no", onClick: () => closeDialog() }
            ]);
        } else {
            updateDialog("怎麼啦？是不是覺得毫無頭緒呢？<br>你可以先試著寫寫看，如果有紅字報錯，我就可以幫你分析原因喔！", [
                { text: "好，我先寫寫看！", type: "yes", onClick: () => closeDialog() },
                { text: "我想問你一些觀念", type: "no", onClick: () => { closeDialog(); document.querySelector('[data-target="tab-ai"]')?.click(); } }
            ]);
        }
    }

    let progressInterval;
    let aiAnalysisTimeout;

    function startAIAnalysisWithProgress() {
        dialogText.innerHTML = `
            穿山甲正在努力分析原因... <br>
            <div style="margin-top: 15px; background: #ffd1dc; border-radius: 10px; height: 14px; overflow: hidden; border: 1px solid #ffb7c5; box-shadow: inset 0 1px 3px rgba(0,0,0,0.1);">
                <div id="ai-progress-fill" style="background: linear-gradient(90deg, #ff9a9e 0%, #ff69b4 100%); width: 0%; height: 100%; transition: width 0.5s ease; border-radius: 10px;"></div>
            </div>
            <p id="ai-progress-text" style="font-size: 0.9em; color: #ff69b4; margin-top: 8px; text-align: center; font-weight: bold;">連線中... 0%</p>
        `;
        dialogChoices.innerHTML = '';

        let progress = 0;
        const progressFill = document.getElementById('ai-progress-fill');
        const progressText = document.getElementById('ai-progress-text');

        clearInterval(progressInterval);
        clearTimeout(aiAnalysisTimeout);

        progressInterval = setInterval(() => {
            if (progress < 95) {
                progress += Math.floor(Math.random() * 4) + 1;
                if (progress > 95) progress = 95;
                if (progressFill) progressFill.style.width = `${progress}%`;
                if (progressText) progressText.innerText = `反思與測試中... ${progress}%`;
            }
        }, 500);

        // 超過 90 秒仍沒有收到 AI 結果，就解除 95% 卡住狀態
        aiAnalysisTimeout = setTimeout(() => {
            clearInterval(progressInterval);

            if (galOverlay.classList.contains('active')) {
                updateDialog(
                    "分析時間過久，可能是AI服務或連線暫時異常，請稍後再試。",
                    [
                        {
                            text: "關閉",
                            type: "no",
                            onClick: () => closeDialog()
                        }
                    ]
                );
            }
        }, 90000);

        // 發送請求，但不用等它慢慢算完！
        fetch('/api/scaffold', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                level_id: currentLevelId,
                code: editor.getValue(),
                error_message: currentRawError
            })
        })
        .then(res => res.json())
        .then(data => {
            if (data.status === "processing") {
                console.log("✅ 任務已交給背景大腦，前端釋放資源，等待 WebSocket 回傳！");
            } else if (data.choices) {
                finishAIAnalysis(data);
            }
        })
        .catch(() => {
            clearInterval(progressInterval);
            clearTimeout(aiAnalysisTimeout);

            if (galOverlay.classList.contains('active')) {
                updateDialog(
                    "糟糕！連線到 AI 失敗了...",
                    [
                        {
                            text: "關閉",
                            type: "no",
                            onClick: () => closeDialog()
                        }
                    ]
                );
            }
        });
    }

    //讓 WebSocket 呼叫的完成處理函數
    function finishAIAnalysis(data) {
        clearInterval(progressInterval);
        clearTimeout(aiAnalysisTimeout);

        const progressFill = document.getElementById('ai-progress-fill');
        const progressText = document.getElementById('ai-progress-text');

        if (galOverlay.classList.contains('active')) {
            if (progressFill) progressFill.style.width = '100%';
            if (progressText) progressText.innerText = '分析完成！ 100%';

            // 延遲一點點讓學生看到 100% 的動畫，然後顯示題目
            setTimeout(() => renderScaffoldChoices(data), 600);
        }
    }

    function renderScaffoldChoices(data) {
        if (!data.choices || data.choices.length === 0) {
            updateDialog("系統好像有點累了，你還是直接看報錯訊息，或是去聊天室問問吧！", [
                { text: "好的", type: "no", onClick: () => closeDialog() }
            ]);
            return;
        }

        // 同一道選擇題只在聊天室記錄一次
        let questionLogged = false;

        const formattedChoices = data.choices.map(choice => ({
            text: choice.text,
            type: choice.is_correct ? "yes" : "no",
            onClick: () => {

                // 第一次作答才把題目加入聊天室
                if (!questionLogged) {
                    appendMsg(data.question, 'ai');
                    questionLogged = true;
                }

                appendMsg("我選擇了：" + choice.text, 'user');

                const cleanFeedback = choice.feedback
                    .replace(/<br>/g, "\n")
                    .replace(/<\/?code>/g, "`");

                appendMsg(cleanFeedback, 'ai');

                updateDialog(choice.feedback, [
                    {
                        text: choice.is_correct ? "我這就去改！" : "重新思考",
                        type: "yes",
                        onClick: () => {
                            if (choice.is_correct) {
                                closeDialog();
                                document.querySelector('[data-target="tab-ai"]')?.click();
                            } else {
                                updateDialog(data.question, formattedChoices, true);
                            }
                        }
                    }
                ]);
            }
        }));

        updateDialog(data.question, formattedChoices, true);
    }

    const mascotBtn = document.getElementById('mascot-btn');
    if (mascotBtn) mascotBtn.addEventListener('click', () => triggerGuidance());

    // ==========================================
    // 自由執行：與正式 Judge 判題分開
    // ==========================================
    const customRunButton = document.getElementById('btn-run-custom');
    const customRunInput = document.getElementById('custom-run-input');
    const customRunOutput = document.getElementById('custom-run-output');
    const customRunStatus = document.getElementById('custom-run-status');

    let customRunBusy = false;

    customRunButton?.addEventListener('click', async () => {
        if (customRunBusy) return;

        const code = editor.getValue();

        if (!code.trim()) {
            customRunOutput.textContent = '請先撰寫程式碼。';
            customRunStatus.textContent = '沒有程式碼';
            customRunStatus.dataset.state = 'error';
            return;
        }

        customRunBusy = true;
        customRunButton.disabled = true;

        customRunStatus.textContent = '執行中…';
        customRunStatus.dataset.state = '';
        customRunOutput.textContent = '正在編譯並執行程式…';

        try {
            const res = await fetch('/api/run', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({
                    code,
                    custom_input: customRunInput.value
                })
            });

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }

            const result = await res.json();
            const blocks = [];

            if (result.stdout) {
                blocks.push(`[stdout]\n${result.stdout}`);
            }

            if (result.stderr) {
                blocks.push(`[stderr]\n${result.stderr}`);
            }

            if (!blocks.length && result.output) {
                blocks.push(result.output);
            }

            if (!blocks.length) {
                blocks.push('（程式沒有輸出）');
            }

            customRunOutput.textContent = blocks.join('\n\n');

            customRunOutput.scrollTop = 0;
            customRunOutput.scrollLeft = 0;

            const success = result.status === 'success';

            customRunStatus.dataset.state = success ? 'success' : 'error';

            const exit = result.exit_code == null
                ? ''
                : ` · 結束碼 ${result.exit_code}`;

            customRunStatus.textContent =
                `${success ? '執行完成' : '執行失敗'}${exit}`;

        } catch (err) {
            console.error('自由執行失敗', err);

            customRunOutput.textContent =
                '執行服務連線失敗，請稍後重試。';

            customRunStatus.textContent = '連線失敗';
            customRunStatus.dataset.state = 'error';

        } finally {
            customRunBusy = false;
            customRunButton.disabled = false;
        }
    });
    // ==========================================
    // 6. 執行判題
    // ==========================================
    function resultTiltHTML(text) {
    return `
        <div class="result-tilt-box">
            <div class="result-hover rbt-1"></div>
            <div class="result-hover rbt-2"></div>
            <div class="result-hover rbt-3"></div>
            <div class="result-hover rbt-4"></div>
            <div class="result-hover rbt-5"></div>
            <div class="result-hover rbt-6"></div>

            <div class="result-tilt-face">
                ${text}
            </div>
        </div>
    `;
}
    let currentRawError = "";
    let isJudging = false; // 防護鎖：用變數直接擋住微秒級的連點

    document.getElementById('btn-play')?.addEventListener('click', () => {
        // 如果已經在判題中，直接退出，無視任何後續點擊
        if (isJudging) return;
        isJudging = true;
        
        // 點擊當下立刻清除殘留的提示框計時器，防止堆疊
        clearTimeout(guidanceTimeout); 

        const btnPlay = document.getElementById('btn-play');
        if (btnPlay) {
            btnPlay.disabled = true; // 畫面依然上鎖
        }

        const judgeTab = document.getElementById('btn-tab-judge') || document.querySelector('[data-target="tab-judge"]');
        const detectTab = document.getElementById('btn-tab-detect') || document.querySelector('[data-target="tab-detect"]');
        const judgeBox = document.getElementById('tab-judge');
        const detectBox = document.getElementById('tab-detect');

        if (judgeTab) judgeTab.click();
        if (judgeBox) {
        judgeBox.innerHTML = resultTiltHTML("> 努力批改中...");
        }
        const timeSpentSec = Math.floor((Date.now() - levelStartTime) / 1000);

        fetch(`/api/judge/${currentLevelId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include', 
            body: JSON.stringify({ code: editor.getValue(), time_spent: timeSpentSec })
        })
        .then(res => res.json())
        .then(data => {
            currentRawError = data.raw_error || data.output || "";
            
            if (data.status !== 'success' && currentRawError) {
                updateEditorDiagnostics(currentRawError);
            } else {
                updateEditorDiagnostics(""); 
            }

            if (data.status === 'success') {
                if (judgeBox) {
    judgeBox.textContent = '✅';
}

if (detectBox) {
    detectBox.textContent = "程式碼無語法錯誤！";
}
                
                currentRawError = "";
                isLevelPassed = true;
                clearTimeout(idleTimeout); 
                localStorage.removeItem(codeKey);
                //localStorage.removeItem(chatKey);

                if (btnPlay) {
                    btnPlay.disabled = true;
                    btnPlay.innerText = "✅ 已通關";
                    btnPlay.style.background = "#94a3b8"; 
                    btnPlay.style.cursor = "not-allowed";
                }

                setTimeout(() => triggerSuccessCelebration(), 500);
            } else {
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #ef4444; font-weight: bold; font-size: 1.1em; padding: 15px;">❌ ${escapeHTML(data.user_output)}</p><p style="color: #888; padding-left: 15px;">請查看「偵測問題」頁籤</p>`;
                if (detectBox) detectBox.innerHTML = `<pre style="color: #ef4444; white-space: pre-wrap; font-family: monospace; padding: 15px;">${escapeHTML(currentRawError)}</pre>`;
                if (detectTab) detectTab.click();
                
                // 只有在「非主動介入」的情況下，才跳出詢問視窗
                if (!data.is_proactive) {
                    guidanceTimeout = setTimeout(() => {
                        triggerGuidance();
                        
                        // 一般報錯，等 1.5 秒提示框跳出時再解鎖
                        if (btnPlay) btnPlay.disabled = false;
                        isJudging = false; 
                    }, 1500); 
                } else {
                    console.log("偵測到即將進行主動關懷，跳過普通詢問步驟。");
                    if (judgeBox) judgeBox.innerHTML += `<p style="color: #ff69b4; padding-left: 15px;">穿山甲正在分析你的程式碼結構...</p>`;
                    
                    // AI 主動介入時，設定 3 秒保底解鎖時間
                    setTimeout(() => {
                        if (btnPlay) btnPlay.disabled = false;
                        isJudging = false;
                    }, 3000);
                }
            }
        })
        .catch(() => { 
            if (judgeBox) judgeBox.innerHTML = "<p style='color: #ef4444; padding: 15px;'>❌ 連線失敗</p>"; 
            
            //  連線出錯：解鎖
            if (btnPlay) btnPlay.disabled = false;
            isJudging = false; 
        });
    });

    // ==========================================
    // 7. 聊天室與其他介面互動
    // ==========================================
    const chatInput = document.getElementById('chat-input'), sendBtn = document.getElementById('send-btn'), history = document.getElementById('chat-history');
    let currentChatLog = [];
    
    // 宣告會話 ID，為了未來多會話功能鋪路，目前先寫死 default
    let currentSessionId = 'default'; 

    // 初始化時向後端請求歷史紀錄
    fetch(`/api/chat/history/${currentLevelId}/${currentSessionId}`, {
        credentials: 'include' 
    })
    .then(res => res.json())
    .then(data => {
        if (data.history && data.history.length > 0) {
            currentChatLog = data.history.map(m => ({
                role: m.role === 'ai' ? 'assistant' : 'user', 
                content: m.content
            }));
            if (history) history.innerHTML = '';
            data.history.forEach(m => appendMsg(m.content, m.role === 'ai' ? 'ai' : 'user', null, false));
        } else {
            if (history) history.innerHTML = '';
            appendMsg("你好！我是穿山甲助教，寫程式卡住的話可以隨時問我喔！", 'ai', null, false);
        }
    })
    .catch(err => console.error("無法載入對話紀錄:", err));

    // 聊天內容 HTML 安全過濾
    function sanitizeChatHTML(value) {
        const template = document.createElement('template');

        // 保留 AI 回覆中的換行
        template.innerHTML = String(value)
            .replace(/\n/g, '<br>');

        const allowedTags = new Set([
            'BR',
            'STRONG',
            'B',
            'EM',
            'I',
            'CODE',
            'PRE',
            'P',
            'UL',
            'OL',
            'LI'
        ]);

        const elements =
            [...template.content.querySelectorAll('*')];

        elements.forEach(element => {
            if (!allowedTags.has(element.tagName)) {
                element.replaceWith(
                    document.createTextNode(
                        element.textContent || ''
                    )
                );
                return;
            }

            // 移除 onclick、style 等所有屬性
            [...element.attributes].forEach(attribute => {
                element.removeAttribute(attribute.name);
            });
        });

        return template.innerHTML;
    }

    function appendMsg(
        text,
        sender,
        msgId = null,
        save = true
    ) {
        if (!history) return;

        const div = document.createElement('div');
        div.className =
            `chat-message ${sender}-message`;

        if (sender === 'user') {
            // 使用者輸入永遠只是文字
            div.textContent = text;

            // 保留使用者自己輸入的換行
            div.style.whiteSpace = 'pre-wrap';
        } else {
            // AI 允許有限的安全格式
            div.innerHTML =
                sanitizeChatHTML(text);
        }

        if (msgId) {
            div.id = msgId;
        }

        history.appendChild(div);
        history.scrollTop =
            history.scrollHeight;

        if (
            save &&
            !isLevelPassed &&
            (
                sender === 'user' ||
                sender === 'ai'
            )
        ) {
            currentChatLog.push({
                role:
                    sender === 'ai'
                        ? 'assistant'
                        : 'user',
                content: text
            });
        }
    }

    //  齒輪面板內的清空紀錄事件監聽（完美保留所有原創邏輯）
    const clearChatBtn = document.getElementById('clear-chat-btn');
    if (clearChatBtn) {
        let confirmTimeout = null;
        let isConfirming = false;
        const originalText = clearChatBtn.innerHTML;

        clearChatBtn.addEventListener('click', () => {
            if (!isConfirming) {
                // 第一階段：進入確認模式
                isConfirming = true;
                clearChatBtn.innerHTML = "確定清空？";
                
                // 暫時覆蓋按鈕樣式為警告紅
                clearChatBtn.style.background = "linear-gradient(180deg, #fecdd3 0%, #e11d48 100%)";
                clearChatBtn.style.color = "white";
                clearChatBtn.style.borderColor = "#9f1239";
                clearChatBtn.style.boxShadow = "0 5px 0 #9f1239";
                
                // 3 秒後自動恢復原狀
                confirmTimeout = setTimeout(() => {
                    isConfirming = false;
                    clearChatBtn.innerHTML = originalText;
                    clearChatBtn.style.background = ""; // 清除 inline style，恢復 CSS 設定
                    clearChatBtn.style.color = "";
                    clearChatBtn.style.borderColor = "";
                    clearChatBtn.style.boxShadow = "";
                }, 3000);
                
            } else {
                // 第二階段：再次點擊，確認執行清空
                clearTimeout(confirmTimeout);
                isConfirming = false;
                
                // 顯示處理中
                clearChatBtn.innerHTML = "處理中...";
                clearChatBtn.disabled = true;

                // 呼叫軟刪除 API
                fetch(`/api/chat/history/${currentLevelId}/${currentSessionId}`, {
                    method: 'DELETE',
                    credentials: 'include'
                })
                .then(res => res.json())
                .then(data => {
                    if (data.success) {
                        // 1. 清空記憶體陣列與快取
                        currentChatLog = [];
                        
                        // 2. 刷新聊天歷史畫面，恢復初始打招呼狀態
                        if (history) {
                            history.innerHTML = '';
                            appendMsg("你好！我是穿山甲助教，寫程式卡住的話可以隨時問我喔！", 'ai', null, false);
                        }

                        // 3. 顯示成功動畫，0.8秒後自動關閉設定面板
                        clearChatBtn.innerHTML = "已清空";
                        clearChatBtn.style.background = "linear-gradient(180deg, #dcfce7 0%, #22c55e 100%)";
                        clearChatBtn.style.borderColor = "#166534";
                        clearChatBtn.style.boxShadow = "0 5px 0 #166534";

                        setTimeout(() => {
                            const settingsOverlay = document.getElementById('settings-overlay');
                            if (settingsOverlay) {
                                settingsOverlay.classList.remove('active');
                            }
                            
                            // 默默將按鈕恢復原狀，等下次打開時是正常的
                            clearChatBtn.innerHTML = originalText;
                            clearChatBtn.style.background = "";
                            clearChatBtn.style.color = "";
                            clearChatBtn.style.borderColor = "";
                            clearChatBtn.style.boxShadow = "";
                            clearChatBtn.disabled = false;
                        }, 800);

                    } else {
                        // 若失敗，偷偷恢復按鈕狀態
                        clearChatBtn.innerHTML = originalText;
                        clearChatBtn.style.background = "";
                        clearChatBtn.style.color = "";
                        clearChatBtn.style.borderColor = "";
                        clearChatBtn.style.boxShadow = "";
                        clearChatBtn.disabled = false;
                    }
                })
                .catch(err => {
                    console.error("清空紀錄失敗:", err);
                    clearChatBtn.innerHTML = originalText;
                    clearChatBtn.style.background = "";
                    clearChatBtn.style.color = "";
                    clearChatBtn.style.borderColor = "";
                    clearChatBtn.style.boxShadow = "";
                    clearChatBtn.disabled = false;
                });
            }
        });
    }

    function sendChat() {
        const text = chatInput.value.trim(); if (!text) return;
        appendMsg(text, 'user'); chatInput.value = '';
        const loadId = 'loading-' + Date.now();
        appendMsg("正在思考中...", 'ai', loadId, false);

        fetch('/api/chat', {
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include', 
            //  送出時帶上 session_id
            body: JSON.stringify({ 
                level_id: currentLevelId, 
                session_id: currentSessionId,
                message: text, 
                code: editor.getValue(), 
                history: currentChatLog.slice(0, -1) 
            })
        }).then(res => res.json()).then(data => {
            const l = document.getElementById(loadId); if (l) l.remove();
            if (data.reply) appendMsg(data.reply, 'ai');
        }).catch(() => {
            const l = document.getElementById(loadId); if (l) l.remove();
            appendMsg("⚠️ 無法連線到AI", 'ai', null, false);
        });
    }

    // 將按鈕與鍵盤動作綁定到 sendChat 函式
    if (sendBtn) {
        sendBtn.addEventListener('click', sendChat);
    }

    if (chatInput) {
        chatInput.addEventListener('keypress', function (e) {
            // 當使用者在輸入框按下 Enter 鍵時，也會觸發發送
            if (e.key === 'Enter') {
                e.preventDefault(); // 避免表單預設的送出或換行行為
                sendChat();
            }
        });
    }

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const targetPane = document.getElementById(targetId);
            const parent = btn.closest('.left-panel') || btn.closest('.bottom-area');
            if (targetPane && parent) {
                parent.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                parent.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
                btn.classList.add('active');
                targetPane.classList.add('active');
            }
        });
    });

    const mainEditorArea = document.getElementById('editor-area');

const themeSelector = document.getElementById('theme-selector');
const themePrefKey = 'pangolin_editor_theme';

// 統一處理主題套用
function applyEditorTheme(theme) {
    mainEditorArea?.classList.remove('editor-theme-dark');

    if (theme === 'dark') {
        editor.setTheme("ace/theme/tomorrow_night_eighties");
        mainEditorArea?.classList.add('editor-theme-dark');
    } else {
        editor.setTheme("ace/theme/chrome");
    }

    editor.resize();
}

if (themeSelector) {
    // 讀取上次選擇，沒有紀錄時預設亮色
    const savedTheme = safeGet(themePrefKey) || 'light';

    themeSelector.value = savedTheme;
    applyEditorTheme(savedTheme);

    // 玩家切換時立刻儲存
    themeSelector.addEventListener('change', (e) => {
        const theme = e.target.value;

        safeSet(themePrefKey, theme);
        applyEditorTheme(theme);
    });
}

    const resX = document.getElementById('resizer-x'), leftPanel = document.getElementById('left-panel');
    const resY = document.getElementById('resizer-y'), editorArea = document.getElementById('editor-area');
    let isResizingX = false, isResizingY = false;
    resX?.addEventListener('mousedown', () => isResizingX = true);
    resY?.addEventListener('mousedown', () => isResizingY = true);

    document.addEventListener('mousemove', (e) => {
        if (isResizingX && leftPanel) { const w = (e.clientX / window.innerWidth) * 100; if (w > 15 && w < 80) { leftPanel.style.width = `${w}%`; editor.resize(); } }
        if (isResizingY && editorArea) { const h = ((e.clientY - 60) / (window.innerHeight - 60)) * 100; if (h > 15 && h < 85) { editorArea.style.height = `${h}%`; editor.resize(); } }
    });
    document.addEventListener('mouseup', () => { isResizingX = false; isResizingY = false; });

    function triggerSuccessCelebration() {
        if (typeof confetti === 'function') {
            const duration = 3 * 1000;
            const animationEnd = Date.now() + duration;
            const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 9999 };
            const interval = setInterval(function() {
                const timeLeft = animationEnd - Date.now();
                if (timeLeft <= 0) return clearInterval(interval);
                const particleCount = 50 * (timeLeft / duration);
                confetti(Object.assign({}, defaults, { particleCount, origin: { x: Math.random() * (0.3 - 0.1) + 0.1, y: Math.random() - 0.2 } }));
                confetti(Object.assign({}, defaults, { particleCount, origin: { x: Math.random() * (0.9 - 0.7) + 0.7, y: Math.random() - 0.2 } }));
            }, 250);
        }

        openDialog();
        const closeBtn = document.getElementById('close-dialog-btn');
        if (closeBtn) closeBtn.style.display = '';

        updateDialog(
            "🎉 太神啦！恭喜你成功通過這關！🎉<br>準備好前往下一關了嗎？",
            [
                {
                    text: "查看本關結果",
                    type: "no",
                    onClick: () => closeDialog()
                },
                {
                    text: "回到關卡選擇",
                    type: "yes",
                    onClick: () => {
                        editor.setValue(
                            "#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}\n",
                            1
                        );
                        localStorage.removeItem(codeKey);
                        window.location.href = levelSelectionUrl;
                    }
                }
            ]
        );
    }

    // ==========================================
    //  8. 程式視覺化播放器控制邏輯 (後端 Trace 串接版)
    // ==========================================
    const openVisBtn = document.getElementById('open-visualizer-btn');
    const closeVisBtn = document.getElementById('close-visualize-btn');
    const visOverlay = document.getElementById('visualize-overlay');
    const visCodeEditorContainer = document.getElementById('visualize-code-editor');
    
    const btnVisPrev = document.getElementById('btn-vis-prev');
    const btnVisNext = document.getElementById('btn-vis-next');
    const btnVisPlay = document.getElementById('btn-vis-play'); //  抓取播放按鈕
    const visStepIndicator = document.getElementById('vis-step-indicator');
    const visAnimStage = document.getElementById('visualize-anim-stage');

    let visualizerEditor = null; 
    let currentMarkerId = null; 
    let currentStep = 0; 
    let dynamicTraceData = [];
    let visPointerAnim = null;
    let isVisPlaying = false; 
    let visPlayInterval = null;
    // ==========================================
    // 程式視覺化：陣列顯示設定規則
    // ==========================================
    // 1. 所有陣列預設顯示前 8 個元素。
    // 2. 未確認初始化的元素顯示「?」，不顯示記憶體殘值。
    // 3. 超過顯示範圍的元素，以省略文字表示。
    // 4. 如果省略範圍內有元素變化，最多額外顯示 8 格。
    // 5. 有效的 char 字串顯示字串摘要及必要的 \0 結尾。
    // 6. 同一步有太多元素變化時，未顯示的部分仍保留省略提示。
    // 7. 前端顯示上限不影響後端已取得的陣列追蹤資料。
    // ==========================================

    const MAX_VISIBLE_ARRAY_CELLS = 8;
    const MAX_EXTRA_CHANGED_CELLS = 8;

    // 記憶體動畫最多列出 4 項變化，其餘以摘要表示。
    // 此限制只影響上方提示文字，不影響記憶體追蹤資料。
    const MAX_MEMORY_CHANGE_NOTICES = 4;

    function initVisualizerEditor() {
        if (!visualizerEditor && visCodeEditorContainer) {
            visualizerEditor = ace.edit("visualize-code-editor");
            visualizerEditor.setTheme("ace/theme/chrome"); 
            visualizerEditor.session.setMode("ace/mode/c_cpp");
            visualizerEditor.setReadOnly(true);
            visualizerEditor.setShowPrintMargin(false);
            visualizerEditor.setOptions({
                fontSize: "16px", showGutter: true, highlightActiveLine: false, showLineNumbers: true, tabSize: 4
            });
        }
    }

    function renderStep(stepIndex) {
        if (!visualizerEditor || stepIndex < 0 || stepIndex >= dynamicTraceData.length) return;

        const stepData = dynamicTraceData[stepIndex];

        // 預設提示（準備執行時）
        let activeLine = stepData.line || 1;
        let indicatorText = `準備開始執行第 ${activeLine} 行`;
        let targetRow = activeLine - 1;

        if (stepIndex > 0) {
            const prevStepData = dynamicTraceData[stepIndex - 1];
            activeLine = prevStepData.line || 1;
            targetRow = activeLine - 1; // 高亮停在上一步

            // --- 1. 偵測輸出變化 (PRINT) ---
            const prevStdout = prevStepData.stdout || "";
            const currStdout = stepData.stdout || "";
            let newOutput = "";
            if (currStdout.length > prevStdout.length) {
                newOutput = currStdout.substring(prevStdout.length);
            }

            // --- 2. 偵測記憶體變化 ---
            const prevState = prevStepData.state || {};
            const currState = stepData.state || {};
            let changes = [];

            for (const key in currState) {
                if (Array.isArray(currState[key])) {
                    for (let i = 0; i < currState[key].length; i++) {
                        let oldVal = prevState[key] ? prevState[key][i] : "";
                        let newVal = currState[key][i];
                        if (oldVal !== newVal && newVal !== "") {
                            let displayOld = oldVal === "" ? "?" : oldVal;
                            changes.push(`陣列 <span style="color:#d81b60; font-weight:900;">${key}[${i}]</span> 從 <span style="color:#888;">${displayOld}</span> 變成 <span style="color:#3b82f6; font-weight:900;">${newVal}</span>`);
                        }
                    }
                } else {
                    let oldVal = prevState[key] !== undefined ? prevState[key] : "";
                    let newVal = currState[key];
                    if (oldVal !== newVal && newVal !== "") {
                        let displayOld = oldVal === "" ? "?" : oldVal;
                        if (typeof newVal === 'string' && newVal.startsWith('0x')) {
                            changes.push(`<span style="color:#8b5cf6; font-weight:900;">指標 ${key}</span> 改變了指向位置`);
                        } else {
                            changes.push(`<span style="color:#d81b60; font-weight:900;">${key}</span> 從 <span style="color:#888;">${displayOld}</span> 變成 <span style="color:#3b82f6; font-weight:900;">${newVal}</span>`);
                        }
                    }
                }
            }

            // --- 3. 決定顯示內容的優先權 ---
            if (newOutput !== "") {
                if (newOutput === "\n") {
                    indicatorText = `執行了換行`;
                } else {
                    // 將換行符號轉為真實的 <br> 換行，並移除雙引號
                    const safeOutput = escapeHTML(newOutput).replace(/\n/g, "<br>");
                    
                    // 如果輸出包含空白，將其替換為可視化的中點，讓學生清楚看到印了幾個空白
                    const visualOutput = safeOutput.replace(/ /g, '<span style="opacity: 0.4;">·</span>');
                    
                    indicatorText = `印出：<span style="color:#16a34a; font-weight:900; background: #f0fdf4; padding: 2px 8px; border-radius: 6px; border: 1px solid #bbf7d0; display: inline-block; vertical-align: top;">${visualOutput}</span>`;
                }
            } else if (changes.length > 0) {
                // ==========================================
                // 記憶體動畫：變化文字顯示規則
                // ==========================================
                // 1. 最多顯示前 4 項變化。
                // 2. 其餘變化只顯示省略數量。
                // 3. 單獨修改的元素仍完整顯示。
                // 4. 不影響下方陣列格子的顯示與追蹤。
                // ==========================================

                const visibleChanges = changes.slice(
                    0,
                    MAX_MEMORY_CHANGE_NOTICES
                );

                const omittedCount =
                    changes.length - visibleChanges.length;

                indicatorText = visibleChanges.join('，');

                if (omittedCount > 0) {
                    indicatorText += `
                        <span style="color: #888; font-weight: normal;">
                            ，另有 ${omittedCount} 項變化已省略，
                            詳細內容請查看下方記憶體
                        </span>
                    `;
                }
            } else {
                // 兩者皆無，顯示執行行號
                indicatorText = `✅ 剛執行完第 ${activeLine} 行`;
            }
        }

        // 更新 UI 文字
        const lineIndicator = document.getElementById('vis-line-indicator');
        if (lineIndicator) {
            lineIndicator.innerHTML = indicatorText;
        }

        // 1. 更新按鈕與文字
        visStepIndicator.innerText = `Step ${stepIndex + 1}/${dynamicTraceData.length}`;
        btnVisPrev.disabled = (stepIndex === 0);
        btnVisPrev.style.opacity = (stepIndex === 0) ? "0.5" : "1";
        btnVisNext.disabled = (stepIndex === dynamicTraceData.length - 1);
        btnVisNext.style.opacity = (stepIndex === dynamicTraceData.length - 1) ? "0.5" : "1";

        //  更新進度條寬度百分比
        const progressBar = document.getElementById('vis-progress-bar');
        if (progressBar && dynamicTraceData.length > 0) {
            // 計算比例：(目前步數 / 總步數-1) * 100
            const progressPercent = dynamicTraceData.length > 1 
                ? (stepIndex / (dynamicTraceData.length - 1)) * 100 
                : 100;
            progressBar.style.width = `${progressPercent}%`;
        }

        // 同步更新終端機畫面 (加入可視化空白)
        const terminalEl = document.getElementById('vis-terminal-content');
        if (terminalEl) {
            // 1. 先用我們寫好的 escapeHTML 把特殊字元跳脫，避免 HTML 標籤被破壞
            let safeStdout = escapeHTML(stepData.stdout || "");
            
            // 2. 把所有的空白鍵 ( ) 替換成帶有半透明 CSS 樣式的中點 (·)
            safeStdout = safeStdout.replace(/ /g, '<span style="opacity: 0.3; font-weight: normal;">·</span>');
            
            // 3. 因為我們加入了 <span> 標籤，所以這裡必須改用 innerHTML
            terminalEl.innerHTML = safeStdout;
        }

        // 2. 更新編輯器高亮 (使用修正後的 targetRow)
        const Range = ace.require("ace/range").Range;
        if (currentMarkerId) visualizerEditor.session.removeMarker(currentMarkerId);
        currentMarkerId = visualizerEditor.session.addMarker(
            new Range(targetRow, 0, targetRow, 200), "vis-highlight-line", "fullLine"
        );
        visualizerEditor.scrollToLine(targetRow, true, true, function () {});

        const innerContent = document.getElementById('vis-inner-content');
        if (innerContent) {
            const currentState = stepData.state || {};
            const state = { ...currentState };
            const leavingKeys = new Set();

            // ==========================================
            // 作用域離開顯示規則
            // ==========================================
            // 如果上一個步驟有某個變數，而目前 GDB state 已經沒有，
            // 代表它剛本行執行後離開作用域。
            // 本步保留最後一次數值並淡化顯示，下一步才完全移除。
            // ==========================================

            if (stepIndex > 0) {
                const previousState =
                    dynamicTraceData[stepIndex - 1].state || {};

                Object.keys(previousState).forEach(key => {
                    if (!(key in currentState)) {
                        state[key] = previousState[key];
                        leavingKeys.add(key);
                    }
                });
            }

            let arraysHtml = "";
            let scalarsHtml = "";

            Object.keys(state).forEach(key => {
                const val = state[key];
                const isLeavingScope = leavingKeys.has(key);
                if (Array.isArray(val)) {
                    // 預設只顯示前 8 格
                    const previewCount = Math.min(
                        MAX_VISIBLE_ARRAY_CELLS,
                        val.length
                    );

                    const visibleIndices = new Set(
                        Array.from({ length: previewCount }, (_, i) => i)
                    );

                    const prevArray = stepIndex > 0
                        ? dynamicTraceData[stepIndex - 1].state?.[key]
                        : null;

                    // 找出前 8 格以外、在這一步發生變化的元素
                    const changedOutside = [];

                    if (Array.isArray(prevArray)) {
                        for (
                            let i = MAX_VISIBLE_ARRAY_CELLS;
                            i < val.length;
                            i++
                        ) {
                            if (prevArray[i] !== val[i]) {
                                changedOutside.push(i);
                            }
                        }
                    }

                    // ==========================================
                    // 字元陣列：辨識有效的 C 字串
                    // ==========================================
                    const isCharArray =
                        stepData.array_types?.[key] === "char";

                    let stringSummaryHtml = "";
                    let terminatorIndex = -1;

                    if (isCharArray) {
                        terminatorIndex = val.indexOf("'\\0'");

                        if (terminatorIndex >= 0) {
                            // 將 \0 前面的已初始化元素還原成位元組
                            const bytes = val
                                .slice(0, terminatorIndex)
                                .map(cell => {
                                    if (
                                        typeof cell !== "string"
                                        || cell === ""
                                    ) {
                                        return null;
                                    }

                                    // 可列印字元，例如 'A'
                                    if (/^'.'$/.test(cell)) {
                                        return cell.charCodeAt(1);
                                    }

                                    // 其他字元可能以整數形式表示
                                    if (/^-?\d+$/.test(cell)) {
                                        return Number(cell) & 0xff;
                                    }

                                    return null;
                                });

                            // 必須確認 \0 之前的每個元素都有有效數值
                            if (bytes.every(Number.isInteger)) {
                                try {
                                    const str = new TextDecoder(
                                        "utf-8",
                                        { fatal: true }
                                    ).decode(new Uint8Array(bytes));

                                    stringSummaryHtml = `
                                        <div style="margin-bottom: 12px; padding: 10px; background: #fdfaf7; border-radius: 8px; text-align: center;">
                                            <span style="color: #888;">目前字串：</span>
                                            <strong style="color: #d81b60; white-space: pre-wrap; overflow-wrap: anywhere;">${escapeHTML(JSON.stringify(str))}</strong>
                                        </div>
                                    `;

                                    // 如果 \0 不在前 8 格，額外顯示結尾位置
                                    if (
                                        terminatorIndex >= MAX_VISIBLE_ARRAY_CELLS
                                    ) {
                                        visibleIndices.add(terminatorIndex);
                                    }
                                } catch (e) {
                                    // 無法還原為有效 UTF-8 時，不顯示字串摘要
                                    // 仍然保留原本的記憶體格子
                                }
                            }
                        }
                    }

                    // ==========================================
                    // 額外顯示發生變化的元素
                    // ==========================================
                    // 大量字串初始化時，不必額外顯示結尾後
                    // 成批初始化為 \0 的所有格子。
                    // ==========================================
                    // 整批初始化顯示規則
                    // ==========================================
                    // 如果陣列原本全部尚未確認初始化，
                    // 本步又一次顯示全部元素，就只保留預設的 8 格。
                    // 單獨修改 a[49] 不受此規則影響。

                    const isBulkInitialization =
                        Array.isArray(prevArray) &&
                        prevArray.length === val.length &&
                        prevArray.every(item => item === "") &&
                        val.every(item => item !== "");

                    const importantChanges = isBulkInitialization
                        ? []
                        : (
                            stringSummaryHtml
                            && changedOutside.length > MAX_EXTRA_CHANGED_CELLS
                        )
                            ? changedOutside.filter(i =>
                                i <= terminatorIndex || val[i] !== "'\\0'"
                            )
                            : changedOutside;

                    for (const index of importantChanges) {
                        if (
                            visibleIndices.size >=
                            previewCount + MAX_EXTRA_CHANGED_CELLS
                        ) {
                            break;
                        }

                        visibleIndices.add(index);
                    }

                    // 按照真正的索引排序
                    const sortedIndices = [...visibleIndices]
                        .sort((a, b) => a - b);

                    const cells = [];
                    let nextIndex = 0;

                    // ==========================================
                    // 依照索引產生格子及省略文字
                    // ==========================================
                    for (const idx of sortedIndices) {
                        // 中間有未顯示的元素
                        if (idx > nextIndex) {
                            const omittedCount = idx - nextIndex;

                            cells.push(`
                                <div style="display: flex; align-items: center; padding: 8px; color: #888; font-size: 0.85rem;">
                                    ⋯ [${nextIndex}～${idx - 1}]
                                    共 ${omittedCount} 格已省略
                                </div>
                            `);
                        }

                        // 未初始化顯示問號
                        const displayValue = val[idx] === ""
                            ? "?"
                            : escapeHTML(String(val[idx]));

                        cells.push(`
                            <div style="
                                display: flex;
                                flex-direction: column;
                                align-items: center;
                                margin: 0 4px;
                            ">
                                <div id="vis-arr-${key}-${idx}" style="
                                    min-width: 45px;
                                    height: 45px;
                                    padding: 0 10px;
                                    box-sizing: border-box;
                                    display: flex;
                                    align-items: center;
                                    justify-content: center;
                                    background: #ffe4e1;
                                    border: 2px solid #f472b6;
                                    border-radius: 8px;
                                    font-weight: bold;
                                    font-size: 1.2rem;
                                    color: #d81b60;
                                    white-space: nowrap;
                                    transition: all 0.3s;
                                ">
                                    ${displayValue}
                                </div>

                                <div style="
                                    font-size: 0.8rem;
                                    color: #888;
                                    margin-top: 4px;
                                ">
                                    [${idx}]
                                </div>
                            </div>
                        `);

                        nextIndex = idx + 1;
                    }

                    // 最後一個可見格子之後仍有元素
                    if (nextIndex < val.length) {
                        const omittedCount = val.length - nextIndex;

                        cells.push(`
                            <div style="display: flex; align-items: center; padding: 8px; color: #888; font-size: 0.85rem;">
                                ⋯ [${nextIndex}～${val.length - 1}]
                                共 ${omittedCount} 格已省略
                            </div>
                        `);
                    }

                    // 計算這一步有多少變化尚未顯示
                    const hiddenChanges = changedOutside.filter(
                        i => !visibleIndices.has(i)
                    ).length;

                    const hiddenChangesHtml = hiddenChanges > 0
                        ? `
                            <div style="margin-top: 8px; text-align: center; color: #888; font-size: 0.85rem;">
                                本步另有 ${hiddenChanges} 個元素變化位於省略範圍
                            </div>
                        `
                        : "";

                    const uninitializedHint = val.includes("")
                        ? `
                            <div style="margin-top: 8px; text-align: center; color: #888; font-size: 0.8rem;">
                                ? 表示尚未確認初始化，不代表實際記憶體內容
                            </div>
                        `
                        : "";

                    arraysHtml += `
                        <div style="
                            margin: 10px;
                            padding: 15px;
                            background: white;
                            border-radius: 12px;
                            box-shadow: 0 4px 10px rgba(0,0,0,0.05);
                            border: 2px dashed #f472b6;
                            opacity: ${isLeavingScope ? "0.45" : "1"};
                            transition: all 0.3s;
                        ">
                            <div style="text-align: center; font-weight: bold; color: #f472b6; margin-bottom: 10px; font-size: 1.1rem;">
                                陣列 ${escapeHTML(key)}（${val.length} 格）
                                ${isLeavingScope ? "－本行執行後離開作用域" : ""}
                            </div>

                            ${stringSummaryHtml}

                            <div style="display: flex; flex-wrap: wrap; gap: 5px; justify-content: center;">
                                ${cells.join("")}
                            </div>

                            ${hiddenChangesHtml}
                            ${uninitializedHint}
                        </div>
                    `;
                } else {
                    // 判斷是否為指標 (簡單判斷：值是否以 0x 開頭的十六進位字串)
                    const isPointer = typeof val === 'string' && val.startsWith('0x');
                    
                    if (isPointer) {
                        // 指標本行執行後離開作用域時，沿用上一個步驟的指標資訊。
                        const previousPointerData = stepIndex > 0
                            ? dynamicTraceData[stepIndex - 1].pointer_info?.[key]
                            : null;

                        const pointerData =
                            stepData.pointer_info?.[key]
                            ?? (isLeavingScope ? previousPointerData : null)
                            ?? {};

                        const targetValue =
                            pointerData.target_value ?? null;

                        scalarsHtml += `
                            <div id="vis-var-${key}"
                                style="
                                    display: flex;
                                    flex-direction: column;
                                    min-width: 180px;
                                    max-width: 280px;
                                    margin: 10px;
                                    border: 3px solid #8b5cf6;
                                    border-radius: 12px;
                                    background: white;
                                    overflow: hidden;
                                    opacity: ${isLeavingScope ? "0.45" : "1"};
                                    transition: all 0.3s;
                                ">

                                <div style="
                                    background: #8b5cf6;
                                    color: white;
                                    font-weight: 900;
                                    text-align: center;
                                    padding: 6px;
                                ">
                                    ${escapeHTML(key)}（指標）
                                    ${isLeavingScope ? "－本行執行後離開作用域" : ""}
                                </div>

                                <div style="
                                    text-align: center;
                                    padding: 10px;
                                ">
                                    <div style="
                                        color: #888;
                                        font-size: 0.8rem;
                                    ">
                                        儲存的位址
                                    </div>

                                    <div style="
                                        font-family: monospace;
                                        word-break: break-all;
                                        color: #6d28d9;
                                    ">
                                        ${escapeHTML(String(val))}
                                    </div>
                                </div>

                                ${
                                    targetValue !== null
                                        ? `
                                            <div style="
                                                border-top: 1px dashed #c4b5fd;
                                                padding: 10px;
                                                text-align: center;
                                            ">
                                                <span style="color:#888;">
                                                    解參考
                                                </span>
                                                <strong style="
                                                    margin-left:6px;
                                                    color:#1e293b;
                                                ">
                                                    *${escapeHTML(key)}
                                                    = ${escapeHTML(String(targetValue))}
                                                </strong>
                                            </div>
                                        `
                                        : ""
                                }
                            </div>
                        `;
                    }
                    else {
                        // --- 一般變數的樣式 ---
                        // 本行執行後離開作用域的變數保留最後一個步驟，
                        // 並以半透明方式提示學生該變數即將消失。
                        scalarsHtml += `
                            <div
                                id="vis-var-${key}"
                                style="
                                    display: flex;
                                    flex-direction: column;
                                    min-width: 100px;
                                    max-width: 250px;
                                    margin: 10px;
                                    border: 3px solid #3b82f6;
                                    border-radius: 12px;
                                    background: white;
                                    box-shadow: 0 4px 10px rgba(59, 130, 246, 0.2);
                                    overflow: hidden;
                                    animation: fadeIn 0.3s ease-in-out;
                                    transition: all 0.3s;
                                    opacity: ${isLeavingScope ? "0.45" : "1"};
                                "
                            >
                                <div style="
                                    background: #3b82f6;
                                    color: white;
                                    font-weight: 900;
                                    font-size: 1.1rem;
                                    text-align: center;
                                    padding: 5px;
                                    white-space: nowrap;
                                    overflow: hidden;
                                    text-overflow: ellipsis;
                                ">
                                    ${escapeHTML(key)}
                                    ${isLeavingScope ? "（本行執行後離開作用域）" : ""}
                                </div>

                                <div style="
                                    text-align: center;
                                    font-size: 1.6rem;
                                    font-weight: bold;
                                    color: #1e293b;
                                    padding: 12px;
                                    word-break: break-all;
                                ">
                                    ${escapeHTML(String(val))}
                                </div>
                            </div>
                        `;
                    }
                }
            });

            let emptyMsg = (Object.keys(state).length === 0) ? `<p style="color: #aaa; margin-top: 20px;">(記憶體目前為空或變數尚未初始化)</p>` : "";

            innerContent.innerHTML = `
                <div style="
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    width: 100%;
                    min-height: 100%;
                    padding: 16px 0;
                ">
                    <div style="
                        display: flex;
                        flex-wrap: wrap;
                        justify-content: center;
                        width: 100%;
                        gap: 10px;
                    ">
                        ${arraysHtml}
                    </div>
                    
                    <div style="
                        display: flex;
                        flex-wrap: wrap;
                        justify-content: center;
                        align-items: flex-end;
                        width: 100%;
                        margin-top: 20px;
                        gap: 10px;
                    ">
                        ${scalarsHtml}
                    </div>
                
                    ${emptyMsg}
                </div>
            `;

            movePointerToChange(stepIndex);
        }
    }

    function movePointerToChange(stepIndex) {
        const pointer = document.getElementById('vis-lottie-pointer');
        const dynamicContent = document.getElementById('vis-dynamic-content');

        if (!pointer || !dynamicContent) return;

        let targetId = null;

        if (stepIndex > 0) {
            const prevState =
                dynamicTraceData[stepIndex - 1].state || {};

            const currState =
                dynamicTraceData[stepIndex].state || {};

            for (const key in currState) {
                if (Array.isArray(currState[key])) {
                    for (let i = 0; i < currState[key].length; i++) {
                        if (
                            !prevState[key] ||
                            prevState[key][i] !== currState[key][i]
                        ) {
                            const candidateId =
                                `vis-arr-${key}-${i}`;

                            // 只有實際顯示的格子才能作為動畫目標
                            if (document.getElementById(candidateId)) {
                                targetId = candidateId;
                                break;
                            }
                        }
                    }
                } else {
                    if (prevState[key] !== currState[key]) {
                        const candidateId = `vis-var-${key}`;

                        if (document.getElementById(candidateId)) {
                            targetId = candidateId;
                            break;
                        }
                    }
                }

                if (targetId) break;
            }
        }

        // 沒有實際記憶體變化時，不顯示穿山甲
        if (!targetId) {
            pointer.style.display = 'none';
            return;
        }

        const targetEl = document.getElementById(targetId);

        if (!targetEl) {
            pointer.style.display = 'none';
            return;
        }

        // ==========================================
        // 只捲動「記憶體區」
        // 不影響外層面板、固定狀態列或整個網頁
        // ==========================================

        const containerRect =
            dynamicContent.getBoundingClientRect();

        const targetRect =
            targetEl.getBoundingClientRect();

        // 取得目標元素在記憶體內容中的中心位置
        const targetCenter =
            targetRect.top
            - containerRect.top
            + dynamicContent.scrollTop
            + targetRect.height / 2;

        // 讓目標元素盡量位於記憶體可視區中央
        const desiredScrollTop =
            targetCenter
            - dynamicContent.clientHeight / 2;

        dynamicContent.scrollTo({
            top: Math.max(0, desiredScrollTop),
            behavior: 'smooth'
        });

        // ==========================================
        // 強調發生變化的元素
        // ==========================================

        targetEl.style.transform = 'scale(1.1)';
        targetEl.style.boxShadow =
            '0 0 15px rgba(244, 114, 182, 0.6)';

        setTimeout(() => {
            targetEl.style.transform = '';
            targetEl.style.boxShadow = '';
        }, 600);

        // ==========================================
        // 移動穿山甲
        // ==========================================

        const pointerWidth = 50;
        const pointerHeight = 50;

        const leftPos =
            (targetRect.left - containerRect.left)
            + dynamicContent.scrollLeft
            + (targetRect.width / 2)
            - (pointerWidth / 2);

        const topPos =
            (targetRect.top - containerRect.top)
            + dynamicContent.scrollTop
            - (pointerHeight / 2)
            - 20;

        pointer.style.display = 'block';
        pointer.style.left = `${leftPos}px`;
        pointer.style.top = `${topPos}px`;
    }

    function toggleVisPlay() {
        if (isVisPlaying) {
            // 暫停
            clearInterval(visPlayInterval);
            isVisPlaying = false;
            if (btnVisPlay) {
                btnVisPlay.innerHTML = '▶ 自動播放';
                btnVisPlay.classList.remove('playing');
            }
        } else {
            // 如果已經到最後一步，從頭開始
            if (currentStep >= dynamicTraceData.length - 1) {
                currentStep = 0;
                renderStep(currentStep);
            }
            
            // 開始播放
            isVisPlaying = true;
            if (btnVisPlay) {
                btnVisPlay.innerHTML = '⏸ 暫停';
                btnVisPlay.classList.add('playing');
            }
            
            visPlayInterval = setInterval(() => {
                if (currentStep < dynamicTraceData.length - 1) {
                    currentStep++;
                    renderStep(currentStep);
                } else {
                    // 播到底自動暫停
                    toggleVisPlay(); 
                }
            }, 1500); // 自動撥放間格
        }
    }

    if (btnVisPrev) btnVisPrev.addEventListener('click', () => {
        if (isVisPlaying) toggleVisPlay(); // 手動操作時中斷播放
        if (currentStep > 0) { currentStep--; renderStep(currentStep); }
    });
    
    if (btnVisNext) btnVisNext.addEventListener('click', () => {
        if (isVisPlaying) toggleVisPlay(); // 手動操作時中斷播放
        if (currentStep < dynamicTraceData.length - 1) { currentStep++; renderStep(currentStep); }
    });

    //  綁定自動播放按鈕
    if (btnVisPlay) btnVisPlay.addEventListener('click', toggleVisPlay);
    // 綁定進度條的點擊跳轉功能
    // ==========================================
    const progressContainer = document.getElementById('vis-progress-container');
    if (progressContainer) {
        progressContainer.addEventListener('click', (e) => {
            if (!dynamicTraceData || dynamicTraceData.length === 0) return;
            
            // 如果正在自動播放，先把它暫停
            if (isVisPlaying) toggleVisPlay(); 
            
            // 取得進度條的位置與寬度
            const rect = progressContainer.getBoundingClientRect();
            // 計算滑鼠點擊的相對 X 座標
            const clickX = e.clientX - rect.left; 
            
            // 計算點擊位置的百分比 (0.0 ~ 1.0)
            let clickRatio = clickX / rect.width;
            // 防呆：確保在 0 到 1 之間
            clickRatio = Math.max(0, Math.min(1, clickRatio)); 
            
            // 換算成確切的步驟索引 (四捨五入)
            const targetStep = Math.round(clickRatio * (dynamicTraceData.length - 1));
            
            // 跳轉並渲染
            currentStep = targetStep;
            renderStep(currentStep);
        });
    }

    if (openVisBtn) {
        openVisBtn.addEventListener('click', () => {
            if (visOverlay) {
                // 每次打開時重置為記憶體視角
                initVisualizerEditor();
                const codeStr = editor.getValue();
                
                if (visualizerEditor) {
                    visualizerEditor.setValue(codeStr, -1);
                }
                
                visOverlay.classList.add('active');
                //  修復嚴重壓縮：Ace Editor 在隱藏狀態下會計算錯尺寸，必須在畫面顯示後強制重繪
                if (visualizerEditor) {
                    setTimeout(() => visualizerEditor.resize(), 50);
                }
                
                // ==========================================
                // 記憶體與動畫區排版
                // ==========================================
                // 1. 上方只有記憶體內容可以捲動。
                // 2. 執行狀態固定在面板最下方。
                // 3. 穿山甲只存在於記憶體區，不會跑進狀態列。
                // ==========================================

                visAnimStage.style.position = 'relative';
                visAnimStage.style.display = 'flex';
                visAnimStage.style.flexDirection = 'column';
                visAnimStage.style.overflow = 'hidden';
                visAnimStage.style.minHeight = '0';

                visAnimStage.innerHTML = `
                    <!-- 可捲動的記憶體與動畫內容 -->
                    <div
                        id="vis-dynamic-content"
                        style="
                            width: 100%;
                            flex: 1;
                            min-height: 0;
                            overflow-y: auto;
                            overflow-x: hidden;
                            position: relative;
                        "
                    >
                        <div
                            id="vis-inner-content"
                            style="
                                display: flex;
                                flex-direction: column;
                                align-items: center;
                                justify-content: flex-start;
                                width: 100%;
                                min-height: 100%;
                                padding: 20px;
                                box-sizing: border-box;
                            "
                        >
                            <div style="
                                width: 40px;
                                height: 40px;
                                border: 4px solid #f3f3f3;
                                border-top: 4px solid #3b82f6;
                                border-radius: 50%;
                                animation: spin 1s linear infinite;
                            "></div>

                            <p style="
                                color: #888;
                                font-weight: bold;
                                margin-top: 20px;
                                font-size: 1.1rem;
                            ">
                                正在交給後端編譯並產生動畫...
                            </p>

                            <style>
                                @keyframes spin {
                                    0% { transform: rotate(0deg); }
                                    100% { transform: rotate(360deg); }
                                }
                            </style>
                        </div>

                        <!-- 穿山甲只存在於可捲動記憶體區 -->
                        <div
                            id="vis-lottie-pointer"
                            style="
                                position: absolute;
                                width: 50px;
                                height: 50px;
                                pointer-events: none;
                                transition:
                                    top 0.4s cubic-bezier(0.25, 1, 0.5, 1),
                                    left 0.4s cubic-bezier(0.25, 1, 0.5, 1);
                                display: none;
                                z-index: 50;
                                filter: drop-shadow(0 4px 6px rgba(0,0,0,0.2));
                            "
                        ></div>
                    </div>

                    <!-- 固定在「記憶體與動畫」最下方 -->
                    <div
                        id="vis-status-area"
                        style="
                            flex: 0 0 64px;
                            height: 64px;
                            box-sizing: border-box;
                            padding: 7px 10px;
                            background: white;
                            border-top: 2px solid var(--border-light);
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            z-index: 100;
                        "
                    >
                        <div
                            id="vis-line-indicator"
                            style="
                                width: 100%;
                                max-height: 50px;
                                overflow-y: auto;
                                box-sizing: border-box;
                                color: var(--text-title);
                                font-size: 1rem;
                                font-weight: bold;
                                line-height: 1.35;
                                text-align: center;
                                background: #fdfaf7;
                                padding: 6px 12px;
                                border-radius: 8px;
                                border: 2px dashed #e6d5c3;
                            "
                        >
                            準備產生視覺化...
                        </div>
                    </div>
                `;

                visPointerAnim = lottie.loadAnimation({
                    container: document.getElementById('vis-lottie-pointer'),
                    renderer: 'svg',
                    loop: true,
                    autoplay: true,
                    //  記得確認這裡是你準備好的 JSON 路徑
                    path: './assets/character/Happy_Dog.json' 
                });

                btnVisPrev.disabled = true;
                btnVisNext.disabled = true;
                visStepIndicator.innerText = "載入中...";

                // 優先使用玩家在「輸入/輸出」填寫的測資
                // 如果沒有填寫，就使用關卡第一筆範例測資
                const traceInput = customRunInput?.value.trim()
                    ? customRunInput.value
                    : currentLevelInputData;

                // 將選定的測資傳給後端
                fetch('/api/trace', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        code: codeStr,
                        input_data: traceInput
                    })
                })
                .then(res => res.json())
                .then(data => {
                    if (data.status === 'success' && data.trace && data.trace.length > 0) {
                        dynamicTraceData = data.trace;
                        currentStep = 0;
                        renderStep(0); 
                    } else {
                        let errorTitle = data.message || '無法取得追蹤數據';
                        let errorDetails = data.details ? escapeHTML(data.details) : '';

                        const errorHeading = data.message === '編譯錯誤'
                            ? '❌ 語法有錯，無法執行！'
                            : '❌ 無法產生程式視覺化';

                        document.getElementById('vis-inner-content').innerHTML = `
                            <p style="color: #ef4444; font-weight: 900; font-size: 1.5rem; margin-bottom: 10px;">${errorHeading}</p>
                            <p style="color: #555; font-weight: bold; margin-bottom: 15px;">${escapeHTML(errorTitle)}</p>
                            ${errorDetails ? `<pre style="background: #fee2e2; color: #b91c1c; padding: 15px; border-radius: 10px; border: 1px solid #fca5a5; max-width: 90%; overflow-x: auto; font-size: 0.9rem; text-align: left;">${errorDetails}</pre>` : ''}
                        `;
                    }
                })
                .catch(err => {
                    document.getElementById('vis-inner-content').innerHTML = `<p style="color: #ef4444; font-weight: bold; text-align: center; margin-top: 50px; font-size: 1.2rem;">❌ 連線至追蹤伺服器失敗，請確認後端已啟動。</p>`;
                });
            }
        });
    }

    if (closeVisBtn) closeVisBtn.addEventListener('click', () => {
        if (visOverlay) {
            // 關閉視窗時，停止正在進行的自動播放
            if (isVisPlaying) {
                toggleVisPlay();
            }

            visOverlay.classList.remove('active');
            if (visPointerAnim) {
                visPointerAnim.destroy();
                visPointerAnim = null;
            }
        }
    });

    // ==========================================
    //  9. 視覺化視窗：三個區塊的拖曳縮放功能
    // ==========================================
    const visResX = document.getElementById('vis-resizer-x');
    const visCodePanel = document.getElementById('vis-code-panel');
    const visRightCol = document.getElementById('vis-right-column');

    const visResY = document.getElementById('vis-resizer-y');
    const visAnimPanel = document.getElementById('vis-anim-panel');
    const visTermPanel = document.getElementById('vis-term-panel');

    let isVisResizingX = false;
    let isVisResizingY = false;

    visResX?.addEventListener('mousedown', (e) => { e.preventDefault(); isVisResizingX = true; });
    visResY?.addEventListener('mousedown', (e) => { e.preventDefault(); isVisResizingY = true; });

    document.addEventListener('mousemove', (e) => {

    // ==============================
    // 左右拖曳
    // 程式碼區 vs 右側動畫/終端機
    // ==============================
    if (isVisResizingX && visCodePanel && visRightCol) {

        const container = visCodePanel.parentElement;
        const rect = container.getBoundingClientRect();

        let ratio = (e.clientX - rect.left) / rect.width;

        // 左側程式碼區限制在 25% ~ 60%
        ratio = Math.max(0.25, Math.min(0.60, ratio));

        visCodePanel.style.flex = `${ratio} 1 0`;
        visRightCol.style.flex = `${1 - ratio} 1 0`;

        // Ace Editor 重新計算寬度
        if (visualizerEditor) {
            requestAnimationFrame(() => {
                visualizerEditor.resize();
            });
        }
    }


    // ==============================
    // 上下拖曳
    // 記憶體動畫區 vs 終端機
    // ==============================
    if (
        isVisResizingY &&
        visAnimPanel &&
        visTermPanel &&
        visRightCol
    ) {

        const colTop = visAnimPanel.getBoundingClientRect().top;
        const usableHeight = visRightCol.offsetHeight - 80;

        let ratio = (e.clientY - colTop) / usableHeight;

        // 上方區域限制在 20% ~ 80%
        ratio = Math.max(0.20, Math.min(0.80, ratio));

        visAnimPanel.style.flex = ratio * 5;
        visTermPanel.style.flex = (1 - ratio) * 5;
    }

});

    document.addEventListener('mouseup', () => {
        isVisResizingX = false;
        isVisResizingY = false;
    });
    
    // ==========================================
    //  10. 系統設定面板互動邏輯
    // ==========================================
    const settingsBtn = document.getElementById('settings-btn');
    const settingsOverlay = document.getElementById('settings-overlay');
    const closeSettingsBtn = document.getElementById('close-settings-btn');

    // 開啟設定面板
    if (settingsBtn && settingsOverlay) {
        settingsBtn.addEventListener('click', () => {
            settingsOverlay.classList.add('active');
        });
    }

    // 點擊叉叉關閉
    if (closeSettingsBtn && settingsOverlay) {
        closeSettingsBtn.addEventListener('click', () => {
            settingsOverlay.classList.remove('active');
        });
    }
    
    // 點擊半透明黑底也能關閉面板
    if (settingsOverlay) {
        settingsOverlay.addEventListener('click', (e) => {
            if (e.target === settingsOverlay) {
                settingsOverlay.classList.remove('active');
            }
        });
    }

});
