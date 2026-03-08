document.addEventListener("DOMContentLoaded", () => {
    // 🌟 解析網址參數 (例如 game.html?level=3 會抓到 3)
    const urlParams = new URLSearchParams(window.location.search);
    const currentLevelId = urlParams.get('level') || 1; // 如果沒帶參數，預設為第 1 關

    // 1. 初始化 Ace Editor (程式碼編輯器)
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome"); // 淺色主題
    editor.session.setMode("ace/mode/c_cpp"); // 設定為 C 語言模式
    
    // 預設填入 C 語言開頭
    const defaultCCode = `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`;
    editor.setValue(defaultCCode, 1); 

    // 2. 頁籤切換邏輯
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const parent = btn.closest('section') || btn.closest('.bottom-area');
            parent.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            parent.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
            
            btn.classList.add('active');
            const targetId = btn.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');
        });
    });

    // ==========================================
    // 3. 載入動態關卡資訊 (🌟 已更新為動態 ID 與標題)
    // ==========================================
    function loadCurrentLevel() {
        console.log(`前端廣播：正在向後端請求第 ${currentLevelId} 關資料...`);
        
        // 🌟 網址改成動態塞入 currentLevelId
        fetch(`http://localhost:5000/api/levels/${currentLevelId}`)
            .then(response => response.json())
            .then(data => {
                console.log("前端廣播：成功收到後端資料！", data); 
                
                const descArea = document.getElementById('level-description');
                if (!descArea) {
                    console.error("前端報錯：在 HTML 裡面找不到 id='level-description' 的區塊！");
                    return;
                }

                if (data.level) {
                    // 🌟 動態替換網頁左上角的關卡大標題
                    const titleElement = document.querySelector('.level-title');
                    if(titleElement) {
                        titleElement.textContent = `第 ${data.level.level_id} 關 - ${data.level.title}`;
                    }

                    descArea.innerHTML = `
                        <h3 style="color: #3b82f6; margin-bottom: 10px;">${data.level.title}</h3>
                        <p style="line-height: 1.6;">${data.level.description}</p>
                        <hr style="margin: 15px 0; border: 0; border-top: 1px solid #ddd;">
                        <h4 style="color: #4b5563; margin-bottom: 10px;">📋 範例輸入/輸出：</h4>
                        <pre style="background: #f3f4f6; padding: 10px; border-radius: 5px; font-family: monospace;">${data.examples.map(ex => `輸入：\n${ex.input_data}\n\n輸出：\n${ex.output_data}`).join('\n\n-------------------\n\n')}</pre>
                    `;
                }
            })
            .catch(err => console.error("無法載入關卡資訊:", err));
    }

    loadCurrentLevel(); // 執行載入

    // ==========================================
    // 4. Lottie 動畫載入
    // ==========================================
    lottie.loadAnimation({
        container: document.getElementById('corner-mascot'),
        renderer: 'svg', loop: true, autoplay: true,
        path: './assets/character/Happy_Dog.json' 
    });

    const galgameAnim = lottie.loadAnimation({
        container: document.getElementById('galgame-mascot'),
        renderer: 'svg', loop: true, autoplay: true,
        path: './assets/character/Happy_Dog.json'
    });

    // ==========================================
    // 5. 倒數計時器
    // ==========================================
    let timerInterval;
    let totalSeconds = 15 * 60; 
    let isPlaying = true; 
    const timerDisplay = document.getElementById('timer-display');
    const btnPause = document.getElementById('btn-pause');

    function updateTimerDisplay() {
        const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
        const s = String(totalSeconds % 60).padStart(2, '0');
        timerDisplay.innerText = `${m}:${s}`;
    }

    function startTimer() {
        timerInterval = setInterval(() => {
            if (totalSeconds > 0) {
                totalSeconds--;
                updateTimerDisplay();
            } else {
                clearInterval(timerInterval);
                alert("時間到！");
            }
        }, 1000);
    }

    updateTimerDisplay();
    startTimer();

    btnPause.addEventListener('click', () => {
        if (isPlaying) {
            clearInterval(timerInterval);
            btnPause.innerText = '▶'; 
            btnPause.title = '繼續';
            btnPause.style.borderColor = '#3b82f6'; 
            btnPause.style.color = '#3b82f6';
        } else {
            startTimer();
            btnPause.innerText = '⏸'; 
            btnPause.title = '暫停';
            btnPause.style.borderColor = '#ef4444'; 
            btnPause.style.color = '#ef4444';
        }
        isPlaying = !isPlaying;
    });

    // ==========================================
    // 6. 綠色 Play 按鈕 (🌟 改為動態呼叫判題 API)
    // ==========================================
    document.getElementById('btn-play').addEventListener('click', () => {
        document.querySelector('[data-target="tab-terminal"]').click();
        const terminal = document.querySelector('#tab-terminal .terminal-text');
        
        terminal.innerHTML = "<span style='color: #888;'>> 將程式碼與測資送往伺服器比對中...</span><br>";
        
        const code = editor.getValue();
        
        // 🌟 網址改成動態塞入 currentLevelId
        fetch(`http://localhost:5000/api/judge/${currentLevelId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code })
        })
        .then(response => response.json())
        .then(data => {
            if (data.status === 'success') {
                terminal.innerHTML += `<br><span style='color: #22c55e;'>${data.output}</span><br><br>`;
                terminal.innerHTML += `<span style='color: #888;'>> 程式執行結束 (耗時 ${data.time})</span>`;
            } else {
                // 如果是 WA (答案錯誤) 或 Error，會在這裡顯示紅字
                terminal.innerHTML += `<br><span style='color: #ef4444;'>${data.output}</span>`;
            }
        })
        .catch(error => {
            console.error('Error:', error);
            terminal.innerHTML += `<br>> <span style='color: #ef4444;'>伺服器連線失敗，請確認 Docker 後端是否啟動。</span>`;
        });
    });

    // ==========================================
    // 7. Galgame 觸發測試 
    // ==========================================
    const mascotBtn = document.getElementById('mascot-btn');
    const galgameOverlay = document.getElementById('galgame-overlay');
    const dialogText = document.getElementById('dialog-text');
    const btnNeedHelp = document.getElementById('btn-need-help');
    const btnNoHelp = document.getElementById('btn-no-help');

    mascotBtn.addEventListener('click', () => {
        if (isPlaying) btnPause.click(); 
        mascotBtn.style.opacity = '0';
        mascotBtn.style.pointerEvents = 'none'; 
        galgameOverlay.classList.add('active');
        dialogText.innerText = "我看你盯著螢幕很久了，是不是遇到困難了呢？需要我給你一些提示嗎？";
        setTimeout(() => { galgameAnim.resize(); galgameAnim.play(); }, 50);
    });

    btnNeedHelp.addEventListener('click', () => {
        dialogText.innerText = "沒問題！這裡有一個關於 `printf` 的小觀念：在 C 語言中，記得字串最後要加上 `\\n` 才會換行喔！要不要再試試看？";
        btnNeedHelp.style.display = 'none'; 
        btnNoHelp.innerText = "我知道了，謝謝你！";
    });

    btnNoHelp.addEventListener('click', () => {
        galgameOverlay.classList.remove('active');
        if (!isPlaying) btnPause.click(); 
        setTimeout(() => {
            mascotBtn.style.opacity = '1';
            mascotBtn.style.pointerEvents = 'auto';
            btnNeedHelp.style.display = 'block';
            btnNoHelp.innerText = "不用，我想自己再試試看。";
        }, 400); 
    });

    // ==========================================
    // 8. 穿山甲 AI 聊天室
    // ==========================================
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const chatHistory = document.getElementById('chat-history');

    function appendMessage(text, sender, msgId = null) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `chat-message ${sender}-message`;
        msgDiv.textContent = text;
        if (msgId) msgDiv.id = msgId;
        chatHistory.appendChild(msgDiv);
        chatHistory.scrollTop = chatHistory.scrollHeight; 
    }

    function handleSend() {
        const text = chatInput.value.trim();
        if (!text) return;
        appendMessage(text, 'user');
        chatInput.value = '';
        const loadingId = 'loading-' + Date.now();
        appendMessage("穿山甲助教正在思考中...", 'ai', loadingId);

        fetch('http://localhost:5000/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text })
        })
        .then(response => response.json())
        .then(data => {
            const loadingElement = document.getElementById(loadingId);
            if (loadingElement) loadingElement.remove();
            if (data.reply) {
                appendMessage(data.reply, 'ai');
            } else if (data.error) {
                appendMessage("系統發生錯誤：" + data.error, 'ai');
            }
        })
        .catch(error => {
            const loadingElement = document.getElementById(loadingId);
            if (loadingElement) loadingElement.remove();
            appendMessage("⚠️ 無法連線到助教的大腦，請確認後端伺服器是否正常運作。", 'ai');
        });
    }

    sendBtn.addEventListener('click', handleSend);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSend();
    });

    // ==========================================
    // 9. 雙向拖曳縮放邏輯 (Resizer)
    // ==========================================
    const resizerX = document.getElementById('resizer-x');
    const leftPanel = document.getElementById('left-panel');
    const resizerY = document.getElementById('resizer-y');
    const editorArea = document.getElementById('editor-area');

    let isResizingX = false;
    let isResizingY = false;

    resizerX.addEventListener('mousedown', () => {
        isResizingX = true;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        leftPanel.style.pointerEvents = 'none';
        document.querySelector('.right-panel').style.pointerEvents = 'none';
    });

    resizerY.addEventListener('mousedown', () => {
        isResizingY = true;
        document.body.style.cursor = 'row-resize';
        document.body.style.userSelect = 'none';
        document.querySelector('.right-panel').style.pointerEvents = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (isResizingX) {
            const newWidth = (e.clientX / window.innerWidth) * 100;
            if (newWidth > 20 && newWidth < 60) { 
                leftPanel.style.width = `${newWidth}%`;
                leftPanel.style.flex = 'none'; 
            }
        }
        if (isResizingY) {
            const headerHeight = 60;
            const availableHeight = window.innerHeight - headerHeight;
            const newHeight = ((e.clientY - headerHeight) / availableHeight) * 100;
            if (newHeight > 20 && newHeight < 80) { 
                editorArea.style.height = `${newHeight}%`;
                editorArea.style.flex = 'none';
            }
        }
        if (isResizingX || isResizingY) editor.resize();
    });

    document.addEventListener('mouseup', () => {
        if (isResizingX || isResizingY) {
            isResizingX = false;
            isResizingY = false;
            document.body.style.cursor = 'default';
            document.body.style.userSelect = 'auto';
            leftPanel.style.pointerEvents = 'auto';
            document.querySelector('.right-panel').style.pointerEvents = 'auto';
            editor.resize();
        }
    });
});