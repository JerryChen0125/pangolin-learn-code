document.addEventListener("DOMContentLoaded", () => {
    // 🌟 解析參數
    const urlParams = new URLSearchParams(window.location.search);
    const currentLevelId = urlParams.get('level') || 1;
    
    // 🌟 定義這關的記憶鑰匙
    const codeKey = `pangolin_code_level_${currentLevelId}`;
    const chatKey = `pangolin_chat_level_${currentLevelId}`;

    // --- 安全防護工具 ---
    const safeGet = (k) => { try { return localStorage.getItem(k); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e) {} };
    const escapeHTML = (str) => str ? str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") : "";

    Object.keys(localStorage).forEach(key => {
        if (key.startsWith('pangolin_code_level_') && key !== codeKey) {
            localStorage.removeItem(key);
        }
        if (key.startsWith('pangolin_chat_level_') && key !== chatKey) {
            localStorage.removeItem(key);
        }
    });

    let isLevelPassed = false; // 通關旗標
    const levelStartTime = Date.now(); // 🌟 進關卡的瞬間，紀錄開始時間
    let idleTimeout; // 🌟 閒置計時器

    // ==========================================
    // 1. 初始化 Ace Editor
    // ==========================================
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome");
    editor.session.setMode("ace/mode/c_cpp");
    editor.setValue(safeGet(codeKey) || `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`, 1);
    
    editor.session.on('change', () => {
        if (!isLevelPassed) safeSet(codeKey, editor.getValue());
        resetIdleTimer(); // 每次打字就重置閒置計時
    });

    // ==========================================
    // 🌟 主題切換邏輯
    // ==========================================
    const themeSelector = document.getElementById('theme-selector');
    if (themeSelector) {
        themeSelector.addEventListener('change', (e) => {
            const theme = e.target.value;
            document.body.classList.remove('theme-dark', 'theme-image');
            
            if (theme === 'dark') {
                document.body.classList.add('theme-dark');
                editor.setTheme("ace/theme/tomorrow_night_eighties"); 
            } else if (theme === 'image') {
                document.body.classList.add('theme-image');
                editor.setTheme("ace/theme/chrome");
            } else {
                editor.setTheme("ace/theme/chrome");
            }
        });
    }

    // ==========================================
    // 2. 頁籤切換邏輯
    // ==========================================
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

    // ==========================================
    // 3. 載入題目資訊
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
        });

    // ==========================================
    // 4. Lottie 動畫
    // ==========================================
    const lp = './assets/character/Happy_Dog.json';
    const corner = document.getElementById('corner-mascot');
    if (corner) lottie.loadAnimation({ container: corner, renderer: 'svg', loop: true, autoplay: true, path: lp });
    
    const galmascot = document.getElementById('galgame-mascot');
    let galAnim;
    if (galmascot) galAnim = lottie.loadAnimation({ container: galmascot, renderer: 'svg', loop: true, autoplay: true, path: lp });

    // ==========================================
    // 🌟 5. 新增：閒置偵測機制 (取代倒數計時器)
    // ==========================================
    function triggerIdleGuidance() {
        const galOverlay = document.getElementById('galgame-overlay');
        // 如果已經通關，或是對話框已經打開了，就不去打擾他
        if (isLevelPassed || (galOverlay && galOverlay.classList.contains('active'))) return;

        openDialog();
        updateDialog(
            "我看你盯著螢幕好一段時間了，是不是遇到困難了呢？<br>需要我幫你看一下目前的程式碼嗎？汪！🐶",
            [
                { 
                    text: "好，我需要幫助！", 
                    type: "yes", 
                    onClick: () => startAIAnalysisWithProgress() // 🌟 點擊後直接啟動進度條與 AI 程式碼分析
                },
                { 
                    text: "沒事，我還在思考中", 
                    type: "no", 
                    onClick: () => closeDialog() 
                }
            ]
        );
    }

    function resetIdleTimer() {
        clearTimeout(idleTimeout);
        if (!isLevelPassed) {
            // 設定 30000 毫秒 (30 秒) 的閒置時間
            idleTimeout = setTimeout(triggerIdleGuidance, 60000); 
        }
    }
    
    // 網頁一載入，就開始默默倒數
    resetIdleTimer();

    // ==========================================
    // 🌟 6. 動態對話引擎 (Galgame Manager)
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
        resetIdleTimer(); // 關閉對話框後，重新開始計算 30 秒閒置
    }

    document.getElementById('close-dialog-btn')?.addEventListener('click', closeDialog);

    function openDialog() {
        if (galOverlay) galOverlay.classList.add('active');
        if (galAnim) { setTimeout(() => { galAnim.resize(); galAnim.goToAndPlay(0); }, 50); }
        clearTimeout(idleTimeout); // 打開對話框時，暫停閒置計時
    }

    // ==========================================
    // 🌟 7. 新版流程：先詢問 -> 答應後跑進度條 -> 給選項
    // ==========================================
    function triggerGuidance() {
        openDialog();
        
        if (currentRawError && currentRawError.trim() !== "") {
            updateDialog(
                "我看你的程式碼好像噴錯了喔！<br>別灰心，需要我一步步引導你找出問題嗎？汪！🐶",
                [
                    { text: "好啊，拜託你了！", type: "yes", onClick: () => startAIAnalysisWithProgress() },
                    { text: "先不用，我想自己抓蟲", type: "no", onClick: () => closeDialog() }
                ]
            );
        } else {
            // 🌟 即使程式碼還沒執行噴錯，也允許使用者「一鍵求救」讓 AI 幫忙看邏輯
            updateDialog(
                "怎麼啦？是不是覺得毫無頭緒呢？<br>需要我幫你看一下目前的程式碼，給你一些思考方向嗎？汪！🐶",
                [
                    { 
                        text: "好，我需要幫助！", 
                        type: "yes", 
                        onClick: () => startAIAnalysisWithProgress() // 🌟 點擊後直接送出程式碼給 AI
                    },
                    { 
                        text: "我想去聊天室問問題", 
                        type: "no", 
                        onClick: () => {
                            closeDialog();
                            document.querySelector('[data-target="tab-ai"]')?.click();
                        } 
                    }
                ]
            );
        }
    }

    // ==========================================
    // 🌟 7. 新版流程：先詢問 -> 答應後跑進度條 -> 給選項
    // ==========================================
    function triggerGuidance() {
        openDialog();
        
        if (currentRawError && currentRawError.trim() !== "") {
            updateDialog(
                "我看你的程式碼好像噴錯了喔！<br>別灰心，需要我一步步引導你找出問題嗎？汪！🐶",
                [
                    { text: "好啊，拜託你了！", type: "yes", onClick: () => startAIAnalysisWithProgress() },
                    { text: "先不用，我想自己抓蟲", type: "no", onClick: () => closeDialog() }
                ]
            );
        } else {
            updateDialog(
                "怎麼啦？是不是覺得毫無頭緒呢？<br>你可以先試著寫寫看，然後按下右上角的「🚀 執行判題」。<br>如果有紅字報錯，我就可以幫你分析原因喔！汪！🐶",
                [
                    { text: "好，我先寫寫看！", type: "yes", onClick: () => closeDialog() },
                    { 
                        text: "我想問你一些觀念", 
                        type: "no", 
                        onClick: () => {
                            closeDialog();
                            document.querySelector('[data-target="tab-ai"]')?.click();
                        } 
                    }
                ]
            );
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
            } else if (progress === 95) {
                if (progressText) progressText.innerText = `快好了，請再等我一下下... 95%`;
            }
        }, 500);

        fetch('http://localhost:5000/api/scaffold', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                level_id: currentLevelId,
                code: editor.getValue(),
                error_message: currentRawError
            })
        })
        .then(res => res.json())
        .then(data => {
            clearInterval(progressInterval);
            if (galOverlay.classList.contains('active')) {
                if (progressFill) progressFill.style.width = '100%';
                if (progressText) progressText.innerText = '分析完成！ 100%';

                setTimeout(() => {
                    renderScaffoldChoices(data);
                }, 600); 
            }
        })
        .catch(() => {
            clearInterval(progressInterval);
            if (galOverlay.classList.contains('active')) {
                updateDialog("糟糕！連線到 AI 大腦失敗了... 📡", [
                    { text: "關閉", type: "no", onClick: () => closeDialog() }
                ]);
            }
        });
    }

    function renderScaffoldChoices(data) {
        if (!data.choices || data.choices.length === 0) {
            updateDialog("系統好像有點累了，你還是直接看報錯訊息，或是去聊天室問問吧！", [
                { text: "好的", type: "no", onClick: () => closeDialog() }
            ]);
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

        if (data.js_simulator_code && data.js_simulator_code.trim() !== "") {
            formattedChoices.unshift({
                text: "▶️ 我想用「動態教學」看程式怎麼跑",
                type: "yes",
                onClick: () => {
                    closeDialog();
                    document.querySelector('[data-target="tab-ai"]')?.click();
                    appendMsg("我選擇了：我想看動態教學", 'user');
                    appendMsg("為你啟動迴圈運轉機！請看畫面中央：", 'ai');
                    
                    if (typeof window.renderLoopVisualizer === "function") {
                        window.renderLoopVisualizer(data);
                    } else {
                        console.error("找不到 window.renderLoopVisualizer 函數！");
                        alert("⚠️ 找不到動畫模組！\n請按 Ctrl + F5 強制重新整理網頁清除快取。");
                    }
                }
            });
        }

        updateDialog(data.question, formattedChoices);
    }

    const mascotBtn = document.getElementById('mascot-btn');
    if (mascotBtn) {
        mascotBtn.addEventListener('click', () => triggerGuidance());
    }

    // ==========================================
    // 8. 核心功能：執行判題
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
            body: JSON.stringify({ 
                code: editor.getValue(),
                time_spent: timeSpentSec // 🌟 將秒數包裝進去送給後端
            })
        })
        .then(res => res.json())
        .then(data => {
            currentRawError = data.raw_error || data.output || "";
            if (data.status === 'success') {
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #22c55e; font-weight: bold; font-size: 1.1em; padding: 15px;">✅ ${escapeHTML(data.user_output)}</p>`;
                if (detectBox) detectBox.innerHTML = "<p style='color: #22c55e; padding: 15px;'>程式碼無語法錯誤！</p>";
                
                currentRawError = "";
                isLevelPassed = true;
                clearTimeout(idleTimeout); // 🌟 通關後停止閒置計時，不打擾
                localStorage.removeItem(codeKey);
                localStorage.removeItem(chatKey);

                // 🚨 防洗分機制 3：立刻鎖死「執行判題」按鈕
                const btnPlay = document.getElementById('btn-play');
                if (btnPlay) {
                    btnPlay.disabled = true;
                    btnPlay.innerText = "✅ 已通關";
                    btnPlay.style.background = "#94a3b8"; // 變灰色
                    btnPlay.style.cursor = "not-allowed";
                }

                // 🌟 新增：延遲 0.5 秒後，彈出慶祝畫面與煙火特效
                setTimeout(() => {
                    triggerSuccessCelebration();
                }, 500);

            } else {
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #ef4444; font-weight: bold; font-size: 1.1em; padding: 15px;">❌ ${escapeHTML(data.user_output)}</p><p style="color: #888; padding-left: 15px;">請查看「偵測問題」頁籤</p>`;
                if (detectBox) detectBox.innerHTML = `<pre style="color: #ef4444; white-space: pre-wrap; font-family: monospace; padding: 15px;">${escapeHTML(currentRawError)}</pre>`;
                if (detectTab) detectTab.click();

                setTimeout(() => {
                    triggerGuidance();
                }, 1500); 
            }
        })
        .catch(() => { if (judgeBox) judgeBox.innerHTML = "<p style='color: #ef4444; padding: 15px;'>❌ 連線失敗</p>"; });
    });

    // ==========================================
    // 9. AI 聊天室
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
    if (currentChatLog.length > 0) {
        currentChatLog.forEach(m => appendMsg(m.content, m.role === 'assistant' ? 'ai' : 'user', null, false));
    } else {
        appendMsg("你好！我是穿山甲助教，寫程式卡住的話可以隨時問我喔！", 'ai', null, false);
    }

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
                if (typeof window.renderLoopVisualizer === "function") {
                    window.renderLoopVisualizer(data);
                } else {
                    alert("⚠️ 找不到動畫模組！\n請按 Ctrl + F5 強制重新整理網頁清除快取。");
                }
            }
            
        }).catch(() => {
            const l = document.getElementById(loadId); if (l) l.remove();
            appendMsg("⚠️ 無法連線到大腦", 'ai', null, false);
        });
    }
    sendBtn?.addEventListener('click', sendChat);
    chatInput?.addEventListener('keypress', (e) => { if(e.key === 'Enter') sendChat(); });

    // ==========================================
    // 10. 雙向拉桿 
    // ==========================================
    const resX = document.getElementById('resizer-x'), leftPanel = document.getElementById('left-panel');
    const resY = document.getElementById('resizer-y'), editorArea = document.getElementById('editor-area');
    let isResizingX = false, isResizingY = false;

    resX?.addEventListener('mousedown', () => isResizingX = true);
    resY?.addEventListener('mousedown', () => isResizingY = true);

    document.addEventListener('mousemove', (e) => {
        if (isResizingX && leftPanel) {
            const w = (e.clientX / window.innerWidth) * 100;
            if (w > 15 && w < 80) { leftPanel.style.width = `${w}%`; editor.resize(); }
        }
        if (isResizingY && editorArea) {
            const h = ((e.clientY - 60) / (window.innerHeight - 60)) * 100;
            if (h > 15 && h < 85) { editorArea.style.height = `${h}%`; editor.resize(); }
        }
    });
    document.addEventListener('mouseup', () => { isResizingX = false; isResizingY = false; });

    // ==========================================
    // 🌟 新增：通關慶祝與煙火特效
    // ==========================================
    function triggerSuccessCelebration() {
        // 1. 施放全螢幕煙火彩帶特效
        if (typeof confetti === 'function') {
            const duration = 3 * 1000;
            const animationEnd = Date.now() + duration;
            const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 9999 };

            function randomInRange(min, max) {
                return Math.random() * (max - min) + min;
            }

            const interval = setInterval(function() {
                const timeLeft = animationEnd - Date.now();
                if (timeLeft <= 0) {
                    return clearInterval(interval);
                }
                const particleCount = 50 * (timeLeft / duration);
                
                confetti(Object.assign({}, defaults, { 
                    particleCount,
                    origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 }
                }));
                confetti(Object.assign({}, defaults, { 
                    particleCount,
                    origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 }
                }));
            }, 250);
        }

        // 2. 彈出快樂小狗的慶祝對話框
        openDialog();
        
        // 🚨 防洗分機制 1：隱藏右上角的 X 關閉按鈕，強迫只能離開
        const closeBtn = document.getElementById('close-dialog-btn');
        if (closeBtn) closeBtn.style.display = 'none';

        updateDialog(
            "🎉 太神啦！恭喜你成功通過這關！🎉<br>你的程式碼邏輯非常完美，汪！🐶<br>準備好前往下一關了嗎？",
            [
                { 
                    text: "回到關卡選擇", 
                    type: "yes", 
                    onClick: () => {
                        // 🚨 防洗分機制 2：重置 Ace Editor 的內容，並清除快取
                        editor.setValue("#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}", 1);
                        localStorage.removeItem(codeKey);
                        
                        // 跳轉回選關頁面
                        window.location.href = 'level_under.html'; 
                    } 
                }
            ]
        );
    }
});