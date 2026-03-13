// frontend/js/visualizer.js
window.renderLoopVisualizer = function(data) {
    console.log("【檢查 AI 回傳的動畫參數】", data.js_simulator_code);

    if (!data.js_simulator_code || data.js_simulator_code.trim() === "") {
        alert("⚠️ 糟糕！AI 這次沒有產生有效的動畫參數，我們換個方式問問看吧！");
        return;
    }

    // 1. 本地瞬間運算資料
    let traceData = [];
    try {
        const simulatorFunc = new Function(data.js_simulator_code);
        traceData = simulatorFunc();
    } catch (e) {
        console.error("迴圈運算失敗:", e);
        alert("⚠️ 動畫解析失敗！可能是程式碼邏輯太複雜，前端無法模擬。");
        return;
    }

    if (!traceData || traceData.length === 0) {
        alert("⚠️ 這個迴圈沒有產生任何變化步驟喔！");
        return;
    }

    // 2. 準備 AI 給的介面參數
    const loopInfo = data.loop_info || { condition: "檢查條件", body: "執行迴圈內容" };

    // 3. 移除舊的視窗 (如果有的話)
    const oldOverlay = document.getElementById('vis-modal-overlay');
    if (oldOverlay) oldOverlay.remove();

    // 4. 建立全新的彈出視窗 UI
    const overlay = document.createElement('div');
    overlay.id = 'vis-modal-overlay';
    overlay.className = 'vis-modal-overlay';
    
    overlay.innerHTML = `
        <div class="vis-modal-content">
            <button class="close-vis-btn" id="close-vis-btn">✖</button>
            <div class="machine-header">⚙️ 迴圈運轉機 (動態演示)</div>
            
            <div class="flowchart">
                <div class="flow-node" id="node-cond">🔍 檢查: ${loopInfo.condition}</div>
                <div class="flow-arrow">⬇️</div>
                <div class="flow-node" id="node-body">🛠️ 執行: ${loopInfo.body}</div>
                <div class="flow-arrow" style="transform: rotate(180deg);">⬆️</div>
            </div>

            <div class="vars-container" id="vars-container"></div>
            
            <button class="btn-play-auto" id="btn-play-auto">▶️ 點我開始運轉</button>
        </div>
    `;
    
    document.body.appendChild(overlay);

    // 觸發淡入動畫
    setTimeout(() => overlay.classList.add('active'), 50);

    // 綁定關閉按鈕
    document.getElementById('close-vis-btn').addEventListener('click', () => {
        overlay.classList.remove('active');
        setTimeout(() => overlay.remove(), 300); // 動畫播完後移除 DOM
    });

    // 5. 初始化變數水桶 UI
    const varsContainer = overlay.querySelector('#vars-container');
    const initialVars = traceData[0];
    let varElements = {};
    
    for (const [key, val] of Object.entries(initialVars)) {
        const bucket = document.createElement('div');
        bucket.className = 'var-bucket';
        bucket.innerHTML = `<span class="var-name">${key}</span><span class="var-value" id="var-${key}">${val}</span>`;
        varsContainer.appendChild(bucket);
        varElements[key] = bucket.querySelector('.var-value');
    }

    // 6. 核心邏輯：自動播放引擎
    const btnPlay = overlay.querySelector('#btn-play-auto');
    const nodeCond = overlay.querySelector('#node-cond');
    const nodeBody = overlay.querySelector('#node-body');
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    btnPlay.addEventListener('click', async () => {
        btnPlay.disabled = true;
        btnPlay.innerText = "🔄 迴圈運轉中...";

        let previousVars = { ...traceData[0] };

        for (let i = 0; i < traceData.length; i++) {
            // 如果視窗被關閉了，就中斷迴圈
            if (!document.getElementById('vis-modal-overlay')) break;

            const currentVars = traceData[i];

            // --- 步驟 A：檢查條件 ---
            nodeBody.classList.remove('active-body');
            nodeCond.classList.add('active-cond');
            await sleep(600); 

            // --- 步驟 B：執行內容與變數變化 ---
            nodeCond.classList.remove('active-cond');
            nodeBody.classList.add('active-body');

            // 檢查數字改變觸發跳動特效
            for (const [key, val] of Object.entries(currentVars)) {
                if (val !== previousVars[key]) {
                    varElements[key].innerText = val;
                    varElements[key].classList.remove('val-changed');
                    void varElements[key].offsetWidth; // 觸發重繪
                    varElements[key].classList.add('val-changed');
                }
            }
            previousVars = { ...currentVars };

            await sleep(800); 
        }

        // 結束動畫
        nodeBody.classList.remove('active-body');
        btnPlay.disabled = false;
        btnPlay.innerText = "▶️ 重新播放";
    });
};