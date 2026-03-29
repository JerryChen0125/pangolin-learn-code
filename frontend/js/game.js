document.addEventListener("DOMContentLoaded", () => {
    let userId = "1";
    try {
        const userData = JSON.parse(sessionStorage.getItem('userData'));
        if (userData && userData.user_id) userId = userData.user_id.toString();
    } catch(e) {}

    const ws = new WebSocket(`ws://localhost:5000/ws/${userId}`);
    ws.onopen = () => console.log("🔗 WebSocket 已連線，隨時接收穿山甲大腦推播！");
    ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === "scaffold_result") {
            console.log("📥 收到 AI 深度思考結果！");
            finishAIAnalysis(data.payload);
        } else if (data.type === "proactive_help") {
            // 🌟 修正 1：後端傳來的欄位名稱是 data.data！
            console.log("🚨 [系統介入] 收到 AI 主動關懷！", data.data);
            triggerProactiveHelp(data.data); 
        }
    };
    // ==========================================
    // 主動介入機制：強制彈出對話框
    // ==========================================
function triggerProactiveHelp(aiData) {
        // 🌟 殺手鐧：取消掉 1.5 秒後預定彈出的常規報錯畫面！
        clearTimeout(guidanceTimeout);

        const galOverlay = document.getElementById('galgame-overlay');
        
        // 1. 強制打開對話框
        if (galOverlay && !galOverlay.classList.contains('active')) {
            galOverlay.classList.add('active');
        }

        // 2. 組合前言文字
        const proactivePrefix = "<strong style='color:#e07a9a;'>【穿山甲的緊急關心 🚨】</strong><br>我看你連續好幾次都卡在類似的地方，先停下手邊的動作深呼吸！<br>我們暫停一下，來看看這個小觀念好嗎？<br><br>";
        const finalQuestion = proactivePrefix + (aiData.question || "跟我一起複習一下吧！");
        
        // 🌟 3. 翻譯蒟蒻：把 AST 的 options 轉換成畫按鈕需要的 choices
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
            choices: formattedChoices // 把轉換好的陣列塞進去！
        };

        // 4. 呼叫你寫好的渲染函數
        if (typeof renderScaffoldChoices === 'function') {
            renderScaffoldChoices(modifiedData);
        } else {
            const dialogText = document.getElementById('dialog-text');
            const dialogChoices = document.getElementById('dialog-choices');
            if(dialogText) dialogText.innerHTML = finalQuestion;
            if(dialogChoices) dialogChoices.innerHTML = `<button class="choice-btn" onclick="document.getElementById('galgame-overlay').classList.remove('active')">好的，謝謝你！</button>`;
        }
    }

    const urlParams = new URLSearchParams(window.location.search);
    const currentLevelId = urlParams.get('level') || 1;
    
    const codeKey = `pangolin_code_level_${currentLevelId}`;
    const chatKey = `pangolin_chat_level_${currentLevelId}`;

    const safeGet = (k) => { try { return localStorage.getItem(k); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e) {} };
    const escapeHTML = (str) => str ? str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";

    Object.keys(localStorage).forEach(key => {
        if (key.startsWith('pangolin_code_level_') && key !== codeKey) localStorage.removeItem(key);
        if (key.startsWith('pangolin_chat_level_') && key !== chatKey) localStorage.removeItem(key);
    });

    let isLevelPassed = false;
    const levelStartTime = Date.now();
    let idleTimeout;
    let currentMarkers = []; 
    let lintTimeout; // 🌟 即時檢查的計時器
    let guidanceTimeout;

    // ==========================================
    // 1. 初始化 Ace Editor 與 即時偵錯 (Debounce)
    // ==========================================
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome");
    editor.session.setMode("ace/mode/c_cpp");
    editor.setValue(safeGet(codeKey) || `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`, 1);
    
    const aiDetectSwitch = document.getElementById('ai-detect-switch'); // 抓取開關元素
    
    editor.session.on('change', () => {
        if (!isLevelPassed) safeSet(codeKey, editor.getValue());
        resetIdleTimer();
        
        editor.getSession().clearAnnotations();
        currentMarkers.forEach(m => editor.getSession().removeMarker(m));
        currentMarkers = [];

        clearTimeout(lintTimeout);
        
        // 🌟 防抖時間稍微拉長到 1.5 秒，避免學生只是稍微停頓就浪費 Token
        lintTimeout = setTimeout(() => {
            const code = editor.getValue();
            if (!code || isLevelPassed) return;

            // 判斷開關狀態
            if (aiDetectSwitch && aiDetectSwitch.checked) {
                // 🛑 開關 ON：呼叫 AI 偵測
                const detectBox = document.getElementById('tab-detect');
                if (detectBox) detectBox.innerHTML = "<p style='color: #888; padding: 15px;'>🤖 AI 大腦正在掃描程式碼...</p>";
                
                fetch('http://localhost:5000/api/ai-detect', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: code })
                })
                .then(res => res.json())
                .then(data => {
                    if (data.ok) {
                        // 將 AI 的文字格式化並顯示在偵測面板
                        if (detectBox) detectBox.innerHTML = `<pre style="white-space: pre-wrap; font-family: inherit; padding: 15px; color: #3b82f6; line-height: 1.6;">${escapeHTML(data.ai)}</pre>`;
                    }
                })
                .catch(err => console.log("AI 偵測失敗:", err));

            } else {
                // 🟢 開關 OFF：使用免費極速的 GCC 語法檢測
                fetch('http://localhost:5000/api/lint', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: code })
                })
                .then(res => res.json())
                .then(data => {
                    if (data.status === 'error' && data.error_message) {
                        updateEditorDiagnostics(data.error_message);
                    }
                })
                .catch(err => console.log("GCC 檢測連線中...", err));
            }
        }, 1500); 
    });

    // ==========================================
    // 2. 標註錯誤函數 (VS Code 風格)
    // ==========================================
    function updateEditorDiagnostics(rawError) {
        const session = editor.getSession();
        session.clearAnnotations();
        currentMarkers.forEach(m => session.removeMarker(m));
        currentMarkers = [];

        if (!rawError) return;

        const errorPattern = /main\.c:(\d+):(\d+):\s+(error|warning):\s+(.*)/g;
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
    fetch(`http://localhost:5000/api/levels/${currentLevelId}`)
    .then(res => res.json())
    .then(data => {
        // 🌟 關鍵修正：檢查 data 是否存在且直接包含 level_id (因為你的後端回傳是扁平的)
        if (data && data.level_id) {
            // 1. 更新標題 (直接用 data.xxx，不要用 data.level.xxx)
            const titleEl = document.querySelector('.level-title');
            if (titleEl) titleEl.textContent = `第 ${data.level_id} 關 - ${data.title}`;
            
            // 2. 更新題目描述
            const descArea = document.getElementById('level-description');
            if (descArea) {
                descArea.innerHTML = `
                    <h3 style="color: #3b82f6; margin-bottom: 10px;">${data.title}</h3>
                    <p style="line-height: 1.6;">${data.description}</p>
                `;
            }

            // 3. 更新分離後的「輸入/輸出說明」
            const inputDescArea = document.getElementById('input-desc-text');
            if (inputDescArea) inputDescArea.innerHTML = data.input_description || "本題無特定輸入要求。";

            const outputDescArea = document.getElementById('output-desc-text');
            if (outputDescArea) outputDescArea.innerHTML = data.output_description || "請參考題目描述。";

            // 4. 更新範例區塊 (安全檢查：如果 data.examples 不存在，就顯示簡化版)
            let exampleHtml = "";
            if (data.examples && Array.isArray(data.examples) && data.examples.length > 0) {
                exampleHtml = `
                    <hr style="margin: 15px 0; border: 0; border-top: 1px solid var(--border-light);">
                    <h4 style="margin-bottom: 10px;">📋 範例輸入/輸出：</h4>
                    <pre style="background: var(--pre-bg); color: var(--pre-text); padding: 15px; border-radius: 8px; font-family: monospace; white-space: pre-wrap;">${data.examples.map(ex => `輸入：\n${ex.input_data}\n\n輸出：\n${ex.output_data}`).join('\n\n---\n\n')}</pre>
                `;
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
        if (!isLevelPassed) idleTimeout = setTimeout(triggerIdleGuidance, 60000); 
    }
    resetIdleTimer();

    // ==========================================
    // 5. 動態對話引擎
    // ==========================================
    const galOverlay = document.getElementById('galgame-overlay');
    const dialogText = document.getElementById('dialog-text');
    const dialogChoices = document.querySelector('.dialog-choices');

    function updateDialog(text, choices) {
        if (!dialogText || !dialogChoices) return;
        dialogText.innerHTML = text; 
        dialogChoices.innerHTML = ''; 
        choices.forEach(choice => {
            const btn = document.createElement('button');
            btn.className = `choice-btn unified-btn`;
            btn.innerHTML = choice.text;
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

    function startAIAnalysisWithProgress() {
        dialogText.innerHTML = `
            穿山甲大腦正在努力為你分析原因... 🧠<br>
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
        progressInterval = setInterval(() => {
            if (progress < 95) {
                progress += Math.floor(Math.random() * 4) + 1; 
                if (progress > 95) progress = 95; 
                if (progressFill) progressFill.style.width = `${progress}%`;
                if (progressText) progressText.innerText = `反思與測試中... ${progress}%`;
            }
        }, 500);

        // 🌟 發送請求，但不用等它慢慢算完！
        fetch('http://localhost:5000/api/scaffold', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ level_id: currentLevelId, code: editor.getValue(), error_message: currentRawError })
        })
        .then(res => res.json())
        .then(data => {
            if (data.status === "processing") {
                console.log("✅ 任務已交給背景大腦，前端釋放資源，等待 WebSocket 回傳！");
            } else if (data.choices) {
                // 如果後端因為某種原因直接回傳了完整資料 (例如保底機制)，就直接執行
                finishAIAnalysis(data);
            }
        }).catch(() => {
            clearInterval(progressInterval);
            if (galOverlay.classList.contains('active')) {
                updateDialog("糟糕！連線到 AI 大腦失敗了... 📡", [{ text: "關閉", type: "no", onClick: () => closeDialog() }]);
            }
        });
    }

    // 🌟 新增：讓 WebSocket 呼叫的完成處理函數
    function finishAIAnalysis(data) {
        clearInterval(progressInterval);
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
            updateDialog("系統好像有點累了，你還是直接看報錯訊息，或是去聊天室問問吧！", [{ text: "好的", type: "no", onClick: () => closeDialog() }]);
            return;
        }

        const formattedChoices = data.choices.map(choice => ({
            text: choice.text,
            type: choice.is_correct ? "yes" : "no",
            onClick: () => {
                appendMsg(data.question, 'ai');
                appendMsg("我選擇了：" + choice.text, 'user');
                const cleanFeedback = choice.feedback.replace(/<br>/g, "\n").replace(/<\/?code>/g, "`");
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
                                updateDialog(data.question, formattedChoices); 
                            }
                        }
                    }
                ]);
            }
        }));

        if (data.js_simulator_code && data.js_simulator_code.trim() !== "") {
            formattedChoices.unshift({
                text: "▶️ 我想用「動態教學」看程式怎麼跑",
                type: "yes",
                onClick: () => {
                    closeDialog();
                    document.querySelector('[data-target="tab-ai"]')?.click();
                    appendMsg("我選擇了：我想看動態教學", 'user');
                    appendMsg("為你啟動迴圈運轉機！請看畫面中央：", 'ai');
                    if (typeof window.renderLoopVisualizer === "function") window.renderLoopVisualizer(data);
                }
            });
        }
        updateDialog(data.question, formattedChoices);
    }

    const mascotBtn = document.getElementById('mascot-btn');
    if (mascotBtn) mascotBtn.addEventListener('click', () => triggerGuidance());

    // ==========================================
    // 6. 執行判題
    // ==========================================
    let currentRawError = "";
    document.getElementById('btn-play')?.addEventListener('click', () => {
        const judgeTab = document.getElementById('btn-tab-judge') || document.querySelector('[data-target="tab-judge"]');
        const detectTab = document.getElementById('btn-tab-detect') || document.querySelector('[data-target="tab-detect"]');
        const judgeBox = document.getElementById('tab-judge');
        const detectBox = document.getElementById('tab-detect');

        if (judgeTab) judgeTab.click();
        if (judgeBox) judgeBox.innerHTML = "<p style='color: #888; padding: 10px;'>> 努力批改中...</p>";

        const timeSpentSec = Math.floor((Date.now() - levelStartTime) / 1000);

        fetch(`http://localhost:5000/api/judge/${currentLevelId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #22c55e; font-weight: bold; font-size: 1.1em; padding: 15px;">✅ ${escapeHTML(data.user_output)}</p>`;
                if (detectBox) detectBox.innerHTML = "<p style='color: #22c55e; padding: 15px;'>程式碼無語法錯誤！</p>";
                
                currentRawError = "";
                isLevelPassed = true;
                clearTimeout(idleTimeout); 
                localStorage.removeItem(codeKey);
                localStorage.removeItem(chatKey);

                const btnPlay = document.getElementById('btn-play');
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
                
                // 🌟 核心修改：只有在「非主動介入」的情況下，才跳出詢問視窗
                if (!data.is_proactive) {
                    guidanceTimeout = setTimeout(() => triggerGuidance(), 1500); 
                } else {
                    console.log("🚨 偵測到即將進行主動關懷，跳過普通詢問步驟。");
                    // 也可以在介面上給一點提示，讓學生知道穿山甲正在趕來的路上
                    if (judgeBox) judgeBox.innerHTML += `<p style="color: #ff69b4; padding-left: 15px;">🤖 穿山甲正在分析你的程式碼結構...</p>`;
                }
            }
        })
        .catch(() => { if (judgeBox) judgeBox.innerHTML = "<p style='color: #ef4444; padding: 15px;'>❌ 連線失敗</p>"; });
    });

    // ==========================================
    // 7. 聊天室與其他介面互動
    // ==========================================
    const chatInput = document.getElementById('chat-input'), sendBtn = document.getElementById('send-btn'), history = document.getElementById('chat-history');
    let currentChatLog = [];
    try { currentChatLog = JSON.parse(safeGet(chatKey)) || []; } catch(e){}

    function appendMsg(text, sender, msgId = null, save = true) {
        if (!history) return;
        const div = document.createElement('div');
        div.className = `chat-message ${sender}-message`;
        div.innerHTML = text;
        if (msgId) div.id = msgId;
        history.appendChild(div);
        history.scrollTop = history.scrollHeight;
        if (save && !isLevelPassed && (sender === 'user' || sender === 'ai')) {
            currentChatLog.push({ role: sender === 'ai' ? 'assistant' : 'user', content: text });
            safeSet(chatKey, JSON.stringify(currentChatLog));
        }
    }

    if (history) history.innerHTML = '';
    if (currentChatLog.length > 0) currentChatLog.forEach(m => appendMsg(m.content, m.role === 'assistant' ? 'ai' : 'user', null, false));
    else appendMsg("你好！我是穿山甲助教，寫程式卡住的話可以隨時問我喔！", 'ai', null, false);

    function sendChat() {
        const text = chatInput.value.trim(); if (!text) return;
        appendMsg(text, 'user'); chatInput.value = '';
        const loadId = 'loading-' + Date.now();
        appendMsg("正在思考中...", 'ai', loadId, false);

        fetch('http://localhost:5000/api/chat', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ level_id: currentLevelId, message: text, code: editor.getValue(), error_message: currentRawError, history: currentChatLog.slice(0, -1) })
        }).then(res => res.json()).then(data => {
            const l = document.getElementById(loadId); if (l) l.remove();
            if (data.reply) appendMsg(data.reply, 'ai');
            if (data.js_simulator_code && data.js_simulator_code.trim() !== "") {
                if (typeof window.renderLoopVisualizer === "function") window.renderLoopVisualizer(data);
            }
        }).catch(() => {
            const l = document.getElementById(loadId); if (l) l.remove();
            appendMsg("⚠️ 無法連線到大腦", 'ai', null, false);
        });
    }
    sendBtn?.addEventListener('click', sendChat);
    chatInput?.addEventListener('keypress', (e) => { if(e.key === 'Enter') sendChat(); });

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

    const themeSelector = document.getElementById('theme-selector');
    if (themeSelector) {
        themeSelector.addEventListener('change', (e) => {
            const theme = e.target.value;
            document.body.classList.remove('theme-dark', 'theme-image');
            if (theme === 'dark') { document.body.classList.add('theme-dark'); editor.setTheme("ace/theme/tomorrow_night_eighties"); } 
            else if (theme === 'image') { document.body.classList.add('theme-image'); editor.setTheme("ace/theme/chrome"); } 
            else { editor.setTheme("ace/theme/chrome"); }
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
        if (closeBtn) closeBtn.style.display = 'none';

        updateDialog("🎉 太神啦！恭喜你成功通過這關！🎉<br>你的程式碼邏輯非常完美，<br>準備好前往下一關了嗎？", [
            { text: "回到關卡選擇", type: "yes", onClick: () => {
                editor.setValue("#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}", 1);
                localStorage.removeItem(codeKey);
                window.location.href = 'level_under.html'; 
            }}
        ]);
    }
});