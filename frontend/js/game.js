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

    // ==========================================
    // 🌟 換題時的「清道夫」機制
    // ==========================================
    Object.keys(localStorage).forEach(key => {
        if (key.startsWith('pangolin_code_level_') && key !== codeKey) {
            localStorage.removeItem(key);
        }
        if (key.startsWith('pangolin_chat_level_') && key !== chatKey) {
            localStorage.removeItem(key);
        }
    });

    let isLevelPassed = false; // 通關旗標

    // ==========================================
    // 1. 初始化 Ace Editor
    // ==========================================
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome");
    editor.session.setMode("ace/mode/c_cpp");
    editor.setValue(safeGet(codeKey) || `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`, 1);
    
    editor.session.on('change', () => {
        if (!isLevelPassed) safeSet(codeKey, editor.getValue());
    });

    // ==========================================
    // 🌟 新增：主題切換邏輯
    // ==========================================
    const themeSelector = document.getElementById('theme-selector');
    if (themeSelector) {
        themeSelector.addEventListener('change', (e) => {
            const theme = e.target.value;
            // 清除現有主題 class
            document.body.classList.remove('theme-dark', 'theme-image');
            
            if (theme === 'dark') {
                document.body.classList.add('theme-dark');
                // 黑色模式切換編輯器為暗色主題 
                editor.setTheme("ace/theme/tomorrow_night_eighties"); 
            } else if (theme === 'image') {
                document.body.classList.add('theme-image');
                // 圖片模式保留淺色編輯器，確保文字清晰
                editor.setTheme("ace/theme/chrome");
            } else {
                // 預設白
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
    // 5. 倒數計時器
    // ==========================================
    let totalSec = 15 * 60, isPaused = false;
    const timerDisplay = document.getElementById('timer-display');
    const btnPause = document.getElementById('btn-pause');

    const timer = setInterval(() => {
        if (!isPaused) {
            totalSec--;
            const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
            const s = String(totalSec % 60).padStart(2, '0');
            if (timerDisplay) timerDisplay.innerText = `${m}:${s}`;
        }
    }, 1000);

    btnPause?.addEventListener('click', () => {
        isPaused = !isPaused;
        btnPause.innerText = isPaused ? '▶' : '⏸';
    });

    // ==========================================
    // 🌟 6. 動態對話引擎 (Galgame Manager)
    // ==========================================
    const galOverlay = document.getElementById('galgame-overlay');
    const dialogText = document.getElementById('dialog-text');
    const dialogChoices = document.querySelector('.dialog-choices');

    // 更新對話與按鈕的核心函數
    function updateDialog(text, choices) {
        if (!dialogText || !dialogChoices) return;
        
        dialogText.innerHTML = text; // 支援 HTML 標籤
        dialogChoices.innerHTML = ''; // 清空舊按鈕
        
        choices.forEach(choice => {
            const btn = document.createElement('button');
            btn.className = `choice-btn unified-btn`;
            btn.innerHTML = choice.text;
            btn.onclick = choice.onClick;
            dialogChoices.appendChild(btn);
        });
    }

    // 關閉對話框
    function closeDialog() {
        if (galOverlay) galOverlay.classList.remove('active');
        if (isPaused) btnPause?.click(); // 恢復計時
    }

    document.getElementById('close-dialog-btn')?.addEventListener('click', closeDialog);

    // 啟動對話框並暫停遊戲
    function openDialog() {
        if (galOverlay) galOverlay.classList.add('active');
        if (galAnim) { setTimeout(() => { galAnim.resize(); galAnim.goToAndPlay(0); }, 50); }
        if (!isPaused) btnPause?.click(); // 暫停計時
    }

    // ==========================================
    // 🌟 7. 智慧引導劇本 (Scaffolding Flow)
    // ==========================================
    function triggerGuidance() {
        openDialog();
        
        // 判斷目前是否有錯誤資訊 (如果有，代表他剛剛執行失敗)
        if (currentRawError && currentRawError.trim() !== "") {
            updateDialog(
                "我看你的程式碼好像噴錯了喔！<br>別灰心，需要我一步步引導你找出問題嗎？汪！🐶",
                [
                    { text: "好啊，拜託你了！", type: "yes", onClick: () => startAIScaffolding() },
                    { text: "先不用，我想自己抓蟲", type: "no", onClick: () => closeDialog() }
                ]
            );
        } else {
            // 沒有錯誤，單純點擊吉祥物求救時的互動
            updateDialog(
                "怎麼啦？是不是覺得毫無頭緒呢？<br>你可以先試著寫寫看，然後按下右上角的「🚀 執行判題」。<br>如果有紅字報錯，我就可以幫你分析原因喔！汪！🐶",
                [
                    { text: "好，我先寫寫看！", type: "yes", onClick: () => closeDialog() },
                    { 
                        text: "我想問你一些觀念", 
                        type: "no", 
                        onClick: () => {
                            closeDialog();
                            // 貼心 UX：自動幫玩家切換到 AI 聊天室頁籤
                            document.querySelector('[data-target="tab-ai"]')?.click();
                        } 
                    }
                ]
            );
        }
    }

    // 向後端請求 AI 動態教學內容
    function startAIScaffolding() {
        updateDialog("穿山甲助教正在大腦中分析你的程式碼與錯誤，請稍候... 🧠", []);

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
                    // 同步寫入聊天室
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
        })
        .catch(() => {
            updateDialog("糟糕！連線到 AI 大腦失敗了... 📡", [
                { text: "關閉", type: "no", onClick: () => closeDialog() }
            ]);
        });
    }

    // 右下角吉祥物點擊觸發 (🌟 改為呼叫新函數)
    const mascotBtn = document.getElementById('mascot-btn');
    if (mascotBtn) {
        mascotBtn.addEventListener('click', () => triggerGuidance());
    }

    // ==========================================
    // 8. 核心功能：執行判題 (🌟 結合主動跳出)
    // ==========================================
    let currentRawError = "";
    document.getElementById('btn-play')?.addEventListener('click', () => {
        const judgeTab = document.getElementById('btn-tab-judge') || document.querySelector('[data-target="tab-judge"]');
        const detectTab = document.getElementById('btn-tab-detect') || document.querySelector('[data-target="tab-detect"]');
        const judgeBox = document.getElementById('tab-judge');
        const detectBox = document.getElementById('tab-detect');

        if (judgeTab) judgeTab.click();
        if (judgeBox) judgeBox.innerHTML = "<p style='color: #888; padding: 10px;'>> 努力批改中...</p>";

        fetch(`http://localhost:5000/api/judge/${currentLevelId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: editor.getValue() })
        })
        .then(res => res.json())
        .then(data => {
            currentRawError = data.raw_error || data.output || "";
            if (data.status === 'success') {
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #22c55e; font-weight: bold; font-size: 1.1em; padding: 15px;">✅ ${escapeHTML(data.user_output)}</p>`;
                if (detectBox) detectBox.innerHTML = "<p style='color: #22c55e; padding: 15px;'>程式碼無語法錯誤！</p>";
                
                // 通關處理
                currentRawError = "";
                isLevelPassed = true;
                localStorage.removeItem(codeKey);
                localStorage.removeItem(chatKey);

            } else {
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #ef4444; font-weight: bold; font-size: 1.1em; padding: 15px;">❌ ${escapeHTML(data.user_output)}</p><p style="color: #888; padding-left: 15px;">請查看「偵測問題」頁籤</p>`;
                if (detectBox) detectBox.innerHTML = `<pre style="color: #ef4444; white-space: pre-wrap; font-family: monospace; padding: 15px;">${escapeHTML(currentRawError)}</pre>`;
                if (detectTab) detectTab.click();

                // 🌟 新增：延遲 1.5 秒後，小狗主動跳出來引導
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
});