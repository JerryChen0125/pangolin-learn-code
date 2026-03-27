document.addEventListener("DOMContentLoaded", () => {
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
            if (data.level) {
                const titleEl = document.querySelector('.level-title');
                if (titleEl) titleEl.textContent = `第 ${data.level.level_id} 關 - ${data.level.title}`;
                
                const descArea = document.getElementById('level-description');
                if (descArea) {
                    descArea.innerHTML = `
                        <h3 style="color: #3b82f6; margin-bottom: 10px;">${data.level.title}</h3>
                        <p style="line-height: 1.6;">${data.level.description}</p>
                        <hr style="margin: 15px 0; border: 0; border-top: 1px solid var(--border-light);">
                        <h4 style="margin-bottom: 10px;">📋 範例輸入/輸出：</h4>
                        <pre style="background: var(--pre-bg); color: var(--pre-text); padding: 10px; border-radius: 5px; font-family: monospace; white-space: pre-wrap; border: 1px solid var(--border-light);">${data.examples.map(ex => `輸入：\n${ex.input_data}\n\n輸出：\n${ex.output_data}`).join('\n\n-------------------\n\n')}</pre>
                    `;
                }
            }
        })
        .catch(err => {
            console.error("載入題目失敗:", err);
            const descArea = document.getElementById('level-description');
            if (descArea) descArea.innerHTML = "<p style='color:red;'>⚠️ 無法連線到伺服器載入題目，請確認後端是否正在運行。</p>";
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
        if (!isLevelPassed) idleTimeout = setTimeout(triggerIdleGuidance, 600000); 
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

        const progressInterval = setInterval(() => {
            if (progress < 95) {
                progress += Math.floor(Math.random() * 4) + 1; 
                if (progress > 95) progress = 95; 
                if (progressFill) progressFill.style.width = `${progress}%`;
                if (progressText) progressText.innerText = `努力思考中... ${progress}%`;
            }
        }, 500);

        fetch('http://localhost:5000/api/scaffold', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ level_id: currentLevelId, code: editor.getValue(), error_message: currentRawError })
        })
        .then(res => res.json())
        .then(data => {
            clearInterval(progressInterval);
            if (galOverlay.classList.contains('active')) {
                if (progressFill) progressFill.style.width = '100%';
                if (progressText) progressText.innerText = '分析完成！ 100%';
                setTimeout(() => renderScaffoldChoices(data), 600); 
            }
        }).catch(() => {
            clearInterval(progressInterval);
            if (galOverlay.classList.contains('active')) {
                updateDialog("糟糕！連線到 AI 大腦失敗了... 📡", [{ text: "關閉", type: "no", onClick: () => closeDialog() }]);
            }
        });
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
                const cleanQuestion = data.question.replace(/<br>/g, "\n").replace(/<\/?code>/g, "`");
                appendMsg("【突發測驗】\n" + cleanQuestion, 'ai');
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
                setTimeout(() => triggerGuidance(), 1500); 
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
        div.textContent = text;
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

    // ==========================================
    // 8. 程式視覺化播放器控制邏輯
    // ==========================================
    const openVisBtn = document.getElementById('open-visualizer-btn');
    const closeVisBtn = document.getElementById('close-visualize-btn');
    const visOverlay = document.getElementById('visualize-overlay');
    const visCodeEditorContainer = document.getElementById('visualize-code-editor');
    
    const btnVisPrev = document.getElementById('btn-vis-prev');
    const btnVisNext = document.getElementById('btn-vis-next');
    const visStepIndicator = document.getElementById('vis-step-indicator');
    const visAnimStage = document.getElementById('visualize-anim-stage');

    let visualizerEditor = null; 
    let currentMarkerId = null; 
    let currentStep = 0; 
    let dynamicTraceData = []; // 🌟 改為存放動態解析出的資料

    // 初始化唯讀編輯器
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

    // 🌟 核心引擎：簡易 C 語言前端解析器 (讀取程式碼，產生變數狀態)
    function parseCodeToTrace(codeText) {
        const lines = codeText.split('\n');
        let trace = [];
        let currentMemory = {}; // 模擬記憶體中的變數

        // 預設第一步：進入 main
        trace.push({ line: 1, msg: "程式準備就緒", variables: {} });

        for (let i = 0; i < lines.length; i++) {
            let lineStr = lines[i].trim();
            if (!lineStr) continue; // 跳過空行

            // 規則 1: 抓取變數宣告與賦值 (例如: int x = 10; 或 int y=20;)
            let matchDeclare = lineStr.match(/int\s+([a-zA-Z_]\w*)\s*=\s*(-?\d+);/);
            if (matchDeclare) {
                let varName = matchDeclare[1];
                let varValue = matchDeclare[2];
                currentMemory[varName] = varValue; // 存入模擬記憶體
                trace.push({
                    line: i + 1,
                    msg: `宣告整數變數 <b>${varName}</b>，並放入數值 <b>${varValue}</b>`,
                    variables: JSON.parse(JSON.stringify(currentMemory)) // 深度複製當前記憶體狀態
                });
                continue;
            }

            // 規則 2: 抓取變數更新 (例如: x = 50;)
            let matchAssign = lineStr.match(/([a-zA-Z_]\w*)\s*=\s*(-?\d+);/);
            if (matchAssign && !lineStr.startsWith('int')) {
                let varName = matchAssign[1];
                let varValue = matchAssign[2];
                if (currentMemory[varName] !== undefined) {
                    currentMemory[varName] = varValue; // 更新記憶體
                    trace.push({
                        line: i + 1,
                        msg: `將變數 <b>${varName}</b> 的值更新為 <b>${varValue}</b>`,
                        variables: JSON.parse(JSON.stringify(currentMemory))
                    });
                }
                continue;
            }

            // 規則 3: 抓取 printf
            if (lineStr.includes("printf")) {
                trace.push({
                    line: i + 1,
                    msg: "呼叫 printf 將結果印出到終端機",
                    variables: JSON.parse(JSON.stringify(currentMemory))
                });
            }
        }

        // 確保至少有一步
        if (trace.length === 0) trace.push({ line: 1, msg: "找不到可解析的變數", variables: {} });
        return trace;
    }

    // 🎬 核心播放函數：根據動態資料畫出變數方塊！
    function renderStep(stepIndex) {
        if (!visualizerEditor || stepIndex < 0 || stepIndex >= dynamicTraceData.length) return;

        const stepData = dynamicTraceData[stepIndex];
        const targetRow = stepData.line - 1; 

        // 1. 更新按鈕與文字
        visStepIndicator.innerText = `Step ${stepIndex + 1}/${dynamicTraceData.length}`;
        btnVisPrev.disabled = (stepIndex === 0);
        btnVisPrev.style.opacity = (stepIndex === 0) ? "0.5" : "1";
        btnVisNext.disabled = (stepIndex === dynamicTraceData.length - 1);
        btnVisNext.style.opacity = (stepIndex === dynamicTraceData.length - 1) ? "0.5" : "1";

        // 2. 更新編輯器高亮
        const Range = ace.require("ace/range").Range;
        if (currentMarkerId) visualizerEditor.session.removeMarker(currentMarkerId);
        currentMarkerId = visualizerEditor.session.addMarker(
            new Range(targetRow, 0, targetRow, 200), "vis-highlight-line", "fullLine"
        );
        visualizerEditor.scrollToLine(targetRow, true, true, function () {});

        // 3. 🌟 動態繪製變數方塊圖形
        if (visAnimStage) {
            let varsHtml = "";
            let varKeys = Object.keys(stepData.variables);
            
            if (varKeys.length === 0) {
                varsHtml = `<p style="color: #aaa; margin-top: 20px;">(記憶體目前為空)</p>`;
            } else {
                // 將每個變數畫成一個精美的卡片/方塊
                varKeys.forEach(key => {
                    varsHtml += `
                        <div style="
                            display: flex; flex-direction: column; width: 100px;
                            border: 3px solid #3b82f6; border-radius: 12px;
                            background: white; box-shadow: 0 4px 10px rgba(59, 130, 246, 0.2);
                            overflow: hidden; animation: fadeIn 0.3s ease-in-out;
                        ">
                            <div style="background: #3b82f6; color: white; font-weight: 900; font-size: 1.2rem; text-align: center; padding: 5px;">
                                ${key}
                            </div>
                            <div style="text-align: center; font-size: 1.8rem; font-weight: bold; color: #1e293b; padding: 15px;">
                                ${stepData.variables[key]}
                            </div>
                        </div>
                    `;
                });
            }

            // 組合到動畫舞台中
            visAnimStage.innerHTML = `
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%;">
                    <h3 style="color: var(--text-title); font-size: 1.4rem; margin-bottom: 30px; text-align: center; background: #fdfaf7; padding: 10px 20px; border-radius: 10px; border: 2px dashed #e6d5c3;">
                        ${stepData.msg}
                    </h3>
                    
                    <div style="display: flex; gap: 20px; flex-wrap: wrap; justify-content: center; align-items: flex-end; min-height: 120px;">
                        ${varsHtml}
                    </div>
                </div>
            `;
        }
    }

    // 綁定上一步 / 下一步
    if (btnVisPrev) btnVisPrev.addEventListener('click', () => {
        if (currentStep > 0) { currentStep--; renderStep(currentStep); }
    });
    if (btnVisNext) btnVisNext.addEventListener('click', () => {
        if (currentStep < dynamicTraceData.length - 1) { currentStep++; renderStep(currentStep); }
    });

    // 🌟 開啟播放器時，進行「即時解析」
    if (openVisBtn) {
        openVisBtn.addEventListener('click', () => {
            if (visOverlay) {
                initVisualizerEditor();
                const codeStr = editor.getValue();
                
                if (visualizerEditor) {
                    visualizerEditor.setValue(codeStr, -1);
                }
                
                // 執行前端程式碼解析，產生動態軌跡
                dynamicTraceData = parseCodeToTrace(codeStr);
                
                currentStep = 0;
                setTimeout(() => renderStep(0), 100); 

                visOverlay.classList.add('active');
            }
        });
    }

    if (closeVisBtn) closeVisBtn.addEventListener('click', () => {
        if (visOverlay) visOverlay.classList.remove('active');
    });
});