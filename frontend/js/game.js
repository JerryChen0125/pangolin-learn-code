document.addEventListener("DOMContentLoaded", () => {
    // 1. 初始化 Ace Editor (程式碼編輯器)
    const editor = ace.edit("code-editor");
    editor.setTheme("ace/theme/chrome"); // 淺色主題
    editor.session.setMode("ace/mode/c_cpp"); // 設定為 C 語言模式
    
    // 預設填入 C 語言開頭
    const defaultCCode = `#include <stdio.h>\n\nint main() {\n    // 請在這裡開始撰寫程式碼\n    \n    return 0;\n}`;
    editor.setValue(defaultCCode, 1); // 1 代表游標移到最後

    // 2. 頁籤切換邏輯 (左側與下方共用)
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // 找出同一區塊內的按鈕與內容
            const parent = btn.closest('section') || btn.closest('.bottom-area');
            parent.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            parent.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
            
            // 啟用點擊的頁籤
            btn.classList.add('active');
            const targetId = btn.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');
        });
    });

    // ==========================================
    // 4. Lottie 動畫載入
    // ==========================================
    // 載入右下角小動畫
    lottie.loadAnimation({
        container: document.getElementById('corner-mascot'),
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: './assets/character/Happy_Dog.json' // 您的動畫路徑
    });

    // 🌟 載入 Galgame 覆蓋層的大動畫 (加上 galgameAnim 變數以便後續喚醒)
    const galgameAnim = lottie.loadAnimation({
        container: document.getElementById('galgame-mascot'),
        renderer: 'svg',
        loop: true,
        autoplay: true,
        path: './assets/character/Happy_Dog.json'
    });

    // ==========================================
    // 5. 倒數計時器 (15 分鐘) 與 暫停切換
    // ==========================================
    let timerInterval;
    let totalSeconds = 15 * 60; // 15 分鐘
    let isPlaying = true; // 預設進頁面就開始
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

    // 進頁面直接啟動倒數
    updateTimerDisplay();
    startTimer();

    // 紅色暫停/繼續按鈕切換邏輯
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
    // 6. 綠色 Play 按鈕 (真實呼叫後端 API)
    // ==========================================
    document.getElementById('btn-play').addEventListener('click', () => {
        document.querySelector('[data-target="tab-terminal"]').click();
        const terminal = document.querySelector('#tab-terminal .terminal-text');
        
        terminal.innerHTML = "<span style='color: #888;'>> 將程式碼送往伺服器中...</span><br>";
        
        const code = editor.getValue();
        
        fetch('http://localhost:5000/api/judge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code })
        })
        .then(response => response.json())
        .then(data => {
            if (data.status === 'success') {
                terminal.innerHTML += `> 編譯成功！執行結果：<br><br>`;
                terminal.innerHTML += `<span style='color: #22c55e;'>${data.output}</span><br><br>`;
                terminal.innerHTML += `<span style='color: #888;'>> 程式執行結束 (耗時 ${data.time})</span>`;
            } else {
                terminal.innerHTML += `<br>> <span style='color: #ef4444;'>錯誤：${data.output}</span>`;
            }
        })
        .catch(error => {
            console.error('Error:', error);
            terminal.innerHTML += `<br>> <span style='color: #ef4444;'>伺服器連線失敗，請確認 Docker 後端是否啟動。</span>`;
        });
    });

    // ==========================================
    // 7. Galgame 觸發測試 (點擊吉祥物開啟)
    // ==========================================
    const mascotBtn = document.getElementById('mascot-btn');
    const galgameOverlay = document.getElementById('galgame-overlay');
    const dialogText = document.getElementById('dialog-text');
    const btnNeedHelp = document.getElementById('btn-need-help');
    const btnNoHelp = document.getElementById('btn-no-help');

    // 點擊右下角吉祥物時
    mascotBtn.addEventListener('click', () => {
        if (isPlaying) btnPause.click(); // 暫停計時器
        
        mascotBtn.style.opacity = '0';
        mascotBtn.style.pointerEvents = 'none'; 
        
        galgameOverlay.classList.add('active');
        dialogText.innerText = "我看你盯著螢幕很久了，是不是遇到困難了呢？需要我給你一些提示嗎？";

        // 🌟 強制喚醒 Lottie 動畫
        setTimeout(() => {
            galgameAnim.resize(); 
            galgameAnim.play();   
        }, 50);
    });

    // 點擊「好啊」
    btnNeedHelp.addEventListener('click', () => {
        dialogText.innerText = "沒問題！這裡有一個關於 `printf` 的小觀念：在 C 語言中，記得字串最後要加上 `\\n` 才會換行喔！要不要再試試看？";
        btnNeedHelp.style.display = 'none'; 
        btnNoHelp.innerText = "我知道了，謝謝你！";
    });

    // 點擊「不用 / 關閉」
    btnNoHelp.addEventListener('click', () => {
        galgameOverlay.classList.remove('active');
        if (!isPlaying) btnPause.click(); // 恢復計時器
        
        setTimeout(() => {
            mascotBtn.style.opacity = '1';
            mascotBtn.style.pointerEvents = 'auto';
            
            btnNeedHelp.style.display = 'block';
            btnNoHelp.innerText = "不用，我想自己再試試看。";
        }, 400); 
    });

    // ==========================================
    // 8. 穿山甲 AI 聊天室 (真實串接 GPT API)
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
        chatHistory.scrollTop = chatHistory.scrollHeight; // 自動捲到最底
    }

    function handleSend() {
        const text = chatInput.value.trim();
        if (!text) return;

        // 1. 顯示玩家的訊息，並清空輸入框
        appendMessage(text, 'user');
        chatInput.value = '';

        // 2. 顯示思考中的提示
        const loadingId = 'loading-' + Date.now();
        appendMessage("穿山甲助教正在思考中...", 'ai', loadingId);

        // 3. 發送請求給後端 API
        fetch('http://localhost:5000/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ message: text })
        })
        .then(response => response.json())
        .then(data => {
            // 收到回覆後，先移除「思考中」的訊息
            const loadingElement = document.getElementById(loadingId);
            if (loadingElement) loadingElement.remove();

            // 顯示 GPT 的真實回覆
            if (data.reply) {
                appendMessage(data.reply, 'ai');
            } else if (data.error) {
                appendMessage("系統發生錯誤：" + data.error, 'ai');
            }
        })
        .catch(error => {
            console.error('Chat API Error:', error);
            const loadingElement = document.getElementById(loadingId);
            if (loadingElement) loadingElement.remove();
            appendMessage("⚠️ 無法連線到助教的大腦，請確認後端伺服器是否正常運作。", 'ai');
        });
    }

    // 綁定發送按鈕與 Enter 鍵
    sendBtn.addEventListener('click', handleSend);
    chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSend();
    });

    // ==========================================
    // --- 進階：雙向拖曳縮放邏輯 (Resizer) ---
    // ==========================================
    const resizerX = document.getElementById('resizer-x');
    const leftPanel = document.getElementById('left-panel');
    
    const resizerY = document.getElementById('resizer-y');
    const editorArea = document.getElementById('editor-area');

    let isResizingX = false;
    let isResizingY = false;

    // 1. 滑鼠按住橫向拖曳桿 (X軸)
    resizerX.addEventListener('mousedown', (e) => {
        isResizingX = true;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        leftPanel.style.pointerEvents = 'none';
        document.querySelector('.right-panel').style.pointerEvents = 'none';
    });

    // 2. 滑鼠按住直向拖曳桿 (Y軸)
    resizerY.addEventListener('mousedown', (e) => {
        isResizingY = true;
        document.body.style.cursor = 'row-resize';
        document.body.style.userSelect = 'none';
        document.querySelector('.right-panel').style.pointerEvents = 'none';
    });

    // 3. 滑鼠移動中 (全域監聽)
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

        if (isResizingX || isResizingY) {
            editor.resize();
        }
    });

    // 4. 滑鼠放開 (結束拖曳)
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