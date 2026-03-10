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
    // 🌟 新增：換題時的「清道夫」機制
    // 清除「其他關卡」的程式碼與對話紀錄，避免瀏覽器被塞爆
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

    // 1. 初始化 Ace Editor
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome");
    editor.session.setMode("ace/mode/c_cpp");
    editor.setValue(safeGet(codeKey) || `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`, 1);
    
    // 🌟 修改：只要還沒通關，就自動存檔
    editor.session.on('change', () => {
        if (!isLevelPassed) {
            safeSet(codeKey, editor.getValue());
        }
    });

    // 2. 頁籤切換邏輯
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

    // 3. 載入題目資訊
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
                        <hr style="margin: 15px 0; border: 0; border-top: 1px solid #ddd;">
                        <h4 style="color: #4b5563; margin-bottom: 10px;">📋 範例輸入/輸出：</h4>
                        <pre style="background: #f3f4f6; padding: 10px; border-radius: 5px; font-family: monospace;">${data.examples.map(ex => `輸入：\n${ex.input_data}\n\n輸出：\n${ex.output_data}`).join('\n\n-------------------\n\n')}</pre>
                    `;
                }
            }
        });

    // 4. Lottie 動畫
    const lp = './assets/character/Happy_Dog.json';
    const corner = document.getElementById('corner-mascot');
    if (corner) lottie.loadAnimation({ container: corner, renderer: 'svg', loop: true, autoplay: true, path: lp });
    
    const galmascot = document.getElementById('galgame-mascot');
    let galAnim;
    if (galmascot) galAnim = lottie.loadAnimation({ container: galmascot, renderer: 'svg', loop: true, autoplay: true, path: lp });

    // 5. 倒數計時器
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

    // 6. 核心功能：執行判題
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
                
                // 🌟 修改：答對了！立刻刪除這關的記憶，並停止存檔
                isLevelPassed = true;
                localStorage.removeItem(codeKey);
                localStorage.removeItem(chatKey);

            } else {
                if (judgeBox) judgeBox.innerHTML = `<p style="color: #ef4444; font-weight: bold; font-size: 1.1em; padding: 15px;">❌ ${escapeHTML(data.user_output)}</p><p style="color: #888; padding-left: 15px;">請查看「偵測問題」頁籤</p>`;
                if (detectBox) detectBox.innerHTML = `<pre style="color: #ef4444; white-space: pre-wrap; font-family: monospace; padding: 15px;">${escapeHTML(currentRawError)}</pre>`;
                if (detectTab) detectTab.click();
            }
        })
        .catch(() => { if (judgeBox) judgeBox.innerHTML = "<p style='color: #ef4444; padding: 15px;'>❌ 連線失敗</p>"; });
    });

    // 7. Galgame 互動
    const mascotBtn = document.getElementById('mascot-btn');
    const galOverlay = document.getElementById('galgame-overlay');
    if (mascotBtn) {
        mascotBtn.addEventListener('click', () => {
            if (galOverlay) galOverlay.classList.add('active');
            if (galAnim) { setTimeout(() => { galAnim.resize(); galAnim.goToAndPlay(0); }, 50); }
        });
    }
    document.getElementById('btn-no-help')?.addEventListener('click', () => {
        if (galOverlay) galOverlay.classList.remove('active');
    });
    document.getElementById('btn-need-help')?.addEventListener('click', () => {
        const txt = document.getElementById('dialog-text');
        if (txt) txt.innerText = "沒問題！這裡有一個關於 `printf` 的小觀念：在 C 語言中，記得字串最後要加上 `\\n` 才會換行喔！要不要再試試看？";
        document.getElementById('btn-need-help').style.display = 'none';
        const btnNo = document.getElementById('btn-no-help');
        if (btnNo) btnNo.innerText = "我知道了，謝謝！";
    });

    // 8. AI 聊天室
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
        
        // 如果已經通關，就不再將對話存入 localStorage
        if (save && !isLevelPassed && (sender === 'user' || sender === 'ai')) {
            currentChatLog.push({ role: sender === 'ai' ? 'assistant' : 'user', content: text });
            safeSet(chatKey, JSON.stringify(currentChatLog));
        }
    }

    // 🌟 修正：渲染前強制清空 HTML，避免「你好」重複出現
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

    // 9. 雙向拉桿 
    const resX = document.getElementById('resizer-x'), leftPanel = document.getElementById('left-panel');
    const resY = document.getElementById('resizer-y'), editorArea = document.getElementById('editor-area');
    let isResizingX = false, isResizingY = false;

    resX?.addEventListener('mousedown', () => isResizingX = true);
    resY?.addEventListener('mousedown', () => isResizingY = true);

    document.addEventListener('mousemove', (e) => {
        if (isResizingX && leftPanel) {
            const w = (e.clientX / window.innerWidth) * 100;
            if (w > 15 && w < 80) leftPanel.style.width = `${w}%`;
            editor.resize();
        }
        if (isResizingY && editorArea) {
            const h = ((e.clientY - 60) / (window.innerHeight - 60)) * 100;
            if (h > 15 && h < 85) editorArea.style.height = `${h}%`;
            editor.resize();
        }
    });
    document.addEventListener('mouseup', () => { isResizingX = false; isResizingY = false; });
});