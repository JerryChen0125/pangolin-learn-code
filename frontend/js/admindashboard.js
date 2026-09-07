let data = null;
let trendChartInstance = null;

const state = {
  view: "overview",
  levelSearch: "",
  playerSearch: "",
  selectedLevelName: null,
  selectedPlayerName: null,
  levelSortCol: "id",  
  levelSortAsc: true, 
};

const els = {
  overviewView: document.getElementById("overviewView"),
  levelView: document.getElementById("levelView"),
  playerView: document.getElementById("playerView"),
  totalUsers: document.getElementById("totalUsers"),
  totalTokens: document.getElementById("totalTokens"),
  totalSubmissions: document.getElementById("totalSubmissions"),
  overallCompletion: document.getElementById("overallCompletion"),
  activeLevels: document.getElementById("activeLevels"),
  chatCount: document.getElementById("chatCount"),
  levelTable: document.getElementById("levelTable"),
  playerTable: document.getElementById("playerTable"),
  levelSearchInput: document.getElementById("levelSearchInput"),
  playerSearchInput: document.getElementById("playerSearchInput"),
  detailTitle: document.getElementById("detailTitle"),
  detailMetrics: document.getElementById("detailMetrics"),
  playerDetailTitle: document.getElementById("playerDetailTitle"),
  playerDetailMetrics: document.getElementById("playerDetailMetrics"),
  trendChart: document.getElementById("trendChart"),
  difficultyChart: document.getElementById("difficultyChart"),
  userRatio: document.getElementById("userRatio"),
  newUsersToday: document.getElementById("newUsersToday"),
  newUsersWeek: document.getElementById("newUsersWeek"),
  inactiveWeek: document.getElementById("inactiveWeek"),
  avgPassRate: document.getElementById("avgPassRate"),
  submitSuccessRate: document.getElementById("submitSuccessRate"),
  avgPassTime: document.getElementById("avgPassTime"),
  levelActiveRatio: document.getElementById("levelActiveRatio"),
  
  // --- AI 與成本監控 (替換後的新元素) ---
  aiChatTotal: document.getElementById("aiChatTotal"),
  aiChatToday: document.getElementById("aiChatToday"),
  aiChatModel: document.getElementById("aiChatModel"),
  aiProactiveTotal: document.getElementById("aiProactiveTotal"),
  aiProactiveToday: document.getElementById("aiProactiveToday"),
  aiProactiveModel: document.getElementById("aiProactiveModel"),
  aiDetectTotal: document.getElementById("aiDetectTotal"),
  aiDetectToday: document.getElementById("aiDetectToday"),
  aiDetectModel: document.getElementById("aiDetectModel"),
  aiScaffoldTotal: document.getElementById("aiScaffoldTotal"),
  aiScaffoldToday: document.getElementById("aiScaffoldToday"),
  aiScaffoldModel: document.getElementById("aiScaffoldModel"),
  modelTokenContainer: document.getElementById("modelTokenContainer"),
  aiReflexionTotal: document.getElementById("aiReflexionTotal"),
  aiReflexionToday: document.getElementById("aiReflexionToday"),
  aiReflexionModel: document.getElementById("aiReflexionModel"),
  aiTimelineTotal: document.getElementById("aiTimelineTotal"),
  aiTimelineToday: document.getElementById("aiTimelineToday"),
  aiTimelineModel: document.getElementById("aiTimelineModel"),
  // ------------------------------------

  petalsIssued: document.getElementById("petalsIssued"),
  petalsConsumed: document.getElementById("petalsConsumed"),
  fertIssued: document.getElementById("fertIssued"),
  newUsersMonth: document.getElementById("newUsersMonth"),
  inactiveWeekPlus: document.getElementById("inactiveWeekPlus"),
  fertConsumed: document.getElementById("fertConsumed"),
  lblNewToday: document.getElementById("lblNewToday"),
  lblNewWeek: document.getElementById("lblNewWeek"),
  lblNewMonth: document.getElementById("lblNewMonth"),
  lblActToday: document.getElementById("lblActToday"),
  lblActWeek: document.getElementById("lblActWeek")
};

function formatNumber(value) {
  return new Intl.NumberFormat("zh-TW").format(value);
}

function formatPercent(value) {
  return `${value.toFixed(1)}%`;
}

function setActiveView(view) {
  state.view = view;
  document.querySelectorAll(".nav-link").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === view);
  });
  els.overviewView.classList.toggle("is-hidden", view !== "overview");
  els.levelView.classList.toggle("is-hidden", view !== "level");
  els.playerView.classList.toggle("is-hidden", view !== "player");

  if (!data) return;// 新增防呆
  
  if (view === "overview") {
    renderCharts();
  }
  if (view === "level") {
    renderLevelTable();
  }
  if (view === "player") {
    renderPlayerTable();
  }
}

function setSummary() {
  const sum = data.summary;
  
  els.totalUsers.textContent = formatNumber(sum.totalUsers);
  els.totalTokens.textContent = formatNumber(sum.totalTokens);
  document.getElementById("estimatedCost").textContent = `約 NT$ ${sum.estimatedCostTwd}`;
  els.totalSubmissions.textContent = formatNumber(sum.totalSubmissions);

  // 上排
  els.userRatio.textContent = `${sum.playerCount || 0} / ${sum.adminCount || 0}`;
  els.newUsersToday.textContent = formatNumber(sum.newUsersToday || 0);
  els.newUsersWeek.textContent = formatNumber(sum.newUsersWeek || 0);
  els.newUsersMonth.textContent = formatNumber(sum.newUsersMonth || 0);

  // 下排
  document.getElementById("todayActive").textContent = formatNumber(sum.todayActive || 0);
  document.getElementById("weekActive").textContent = formatNumber(sum.weekActive || 0);
  els.inactiveWeekPlus.textContent = formatNumber(sum.inactiveWeekPlus || 0);

  if (els.overallCompletion) els.overallCompletion.textContent = formatPercent(sum.overallCompletion || 0);
  if (els.submitSuccessRate) els.submitSuccessRate.textContent = formatPercent(sum.submitSuccessRate || 0);
  if (els.avgPassTime) els.avgPassTime.textContent = `${sum.avgPassTime || 0} 秒`;

  els.levelActiveRatio.textContent = `${sum.activeLevels || 0} / ${sum.inactiveLevels || 0}`;

  // --- 更新 AI 行為面板 ---
  const ai = sum.aiStats;
  if (ai) {
    if (els.aiChatTotal) els.aiChatTotal.textContent = formatNumber(ai.chat.total || 0);
    if (els.aiChatToday) els.aiChatToday.textContent = formatNumber(ai.chat.today || 0);
    if (els.aiChatModel) els.aiChatModel.textContent = ai.chat.model;
    
    if (els.aiProactiveTotal) els.aiProactiveTotal.textContent = formatNumber(ai.proactive.total || 0);
    if (els.aiProactiveToday) els.aiProactiveToday.textContent = formatNumber(ai.proactive.today || 0);
    if (els.aiProactiveModel) els.aiProactiveModel.textContent = ai.proactive.model;
    
    if (els.aiDetectTotal) els.aiDetectTotal.textContent = formatNumber(ai.detect.total || 0);
    if (els.aiDetectToday) els.aiDetectToday.textContent = formatNumber(ai.detect.today || 0);
    if (els.aiDetectModel) els.aiDetectModel.textContent = ai.detect.model;
    
    if (els.aiScaffoldTotal) els.aiScaffoldTotal.textContent = formatNumber(ai.scaffold.total || 0);
    if (els.aiScaffoldToday) els.aiScaffoldToday.textContent = formatNumber(ai.scaffold.today || 0);
    if (els.aiScaffoldModel) els.aiScaffoldModel.textContent = ai.scaffold.model;
    
    if (els.aiReflexionTotal) els.aiReflexionTotal.textContent = formatNumber(ai.reflexion.total || 0);
    if (els.aiReflexionToday) els.aiReflexionToday.textContent = formatNumber(ai.reflexion.today || 0);
    if (els.aiReflexionModel) els.aiReflexionModel.textContent = ai.reflexion.model;
    
    if (els.aiTimelineTotal) els.aiTimelineTotal.textContent = formatNumber(ai.timeline.total || 0);
    if (els.aiTimelineToday) els.aiTimelineToday.textContent = formatNumber(ai.timeline.today || 0);
    if (els.aiTimelineModel) els.aiTimelineModel.textContent = ai.timeline.model;
  }

  // --- 動態渲染各模型 Token 消耗 ---
  if (sum.modelTokens && els.modelTokenContainer) {
    els.modelTokenContainer.innerHTML = Object.entries(sum.modelTokens)
      .map(([model, tokens]) => `
        <div class="status-item" style="border-left: 4px solid #a6d8f5; background: linear-gradient(to right, rgba(166, 216, 245, 0.15), transparent);">
          <span style="color: #6a5854; font-weight: 600; font-size: 0.85rem;"> ${model}</span>
          <strong style="color: #437699; margin-top: 6px;">
            ${formatNumber(tokens)}
            <span style="font-size: 0.75rem; font-weight: normal; color: #8f7f7a; margin-left: 2px;">Tokens</span>
          </strong>
        </div>
      `).join('');
  }

  els.petalsIssued.textContent = formatNumber(sum.petalsIssued || 0);
  els.petalsConsumed.textContent = formatNumber(sum.petalsConsumed || 0);
  els.fertIssued.textContent = formatNumber(sum.fertIssued || 0);
  els.fertConsumed.textContent = formatNumber(sum.fertConsumed || 0);
  els.lblNewToday.textContent = sum.lblToday || "";
  els.lblNewWeek.textContent = sum.lblWeek || "";
  els.lblNewMonth.textContent = sum.lblMonth || "";
  els.lblActToday.textContent = sum.lblToday || "";
  els.lblActWeek.textContent = sum.lblWeek || "";
}

// WebSocket 全端接管連線
// ==========================================
function setupAdminWebSocket() {
  // 將連線網址強制指向後端 5000 port 的安全通道
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.hostname}:5000/ws/admin`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log("🔗 管理員戰情室 WebSocket 已連線");
  };

  ws.onmessage = (event) => {
    try {
      const socketData = JSON.parse(event.data);
      
      // 方案 B：初始載入接收全部資料
      if (socketData.type === 'init') {
        data = socketData.payload;
        setSummary();
        setActiveView("overview");
      } 
      // 方案 B：有學生動作時，疊加新數據與動態牆
      else if (socketData.type === 'update') {
        data.summary = socketData.payload.summary;
        setSummary();
        addLiveFeedEvent(socketData.payload.live_feed);
      }
    } catch (e) {
      console.error("解析 WebSocket 訊息失敗", e);
    }
  };

  ws.onclose = (event) => {
    if (event.code === 1008) {
      alert("安全警告：權限不足或登入狀態異常，已切斷連線");
      window.location.href = "/login.html";
    }
  };
}

function addLiveFeedEvent(payload) {
  const list = document.getElementById("liveFeedList");
  const emptyMsg = list.querySelector(".feed-empty");
  if (emptyMsg) emptyMsg.remove();

  const li = document.createElement("li");
  li.className = "feed-item";
  
  const timeStr = new Date().toLocaleTimeString('zh-TW', { hour12: false, hour: '2-digit', minute: '2-digit', second:'2-digit' });
  
  li.innerHTML = `
    <span class="feed-time">${timeStr}</span>
    <span class="feed-user">${payload.username}</span>
    <span class="feed-event">${payload.event}</span>
  `;
  
  // 將最新動態插在最上面
  list.insertBefore(li, list.firstChild);
  
  // 最多保留 50 筆紀錄，防止記憶體溢出
  if (list.children.length > 50) {
    list.removeChild(list.lastChild);
  }
}

// 初始化時直接啟動 WS，捨棄舊的 HTTP fetch
function initDashboard() {
  setupAdminWebSocket();
}

function createBadge(difficulty) {
  const map = {
    easy: "簡單",
    medium: "中等",
    hard: "困難",
  };
  return `<span class="badge ${difficulty}">${map[difficulty] || difficulty}</span>`;
}

function renderLevelTable() {
  const query = state.levelSearch.trim().toLowerCase();

  // 1. 複製一份資料來進行排序
  let sortedLevels = [...data.levels].sort((a, b) => {
    let valA = a[state.levelSortCol];
    let valB = b[state.levelSortCol];
    
    // 數值比較
    if (valA < valB) return state.levelSortAsc ? -1 : 1;
    if (valA > valB) return state.levelSortAsc ? 1 : -1;
    return 0;
  });

  // 2. 進行搜尋過濾
  const filteredLevels = sortedLevels.filter((item) =>
    item.name.toLowerCase().includes(query) || item.difficulty.includes(query)
  );

  // 3. 渲染 HTML (加入 ID 欄位，移除 avgToken)
  els.levelTable.innerHTML = filteredLevels
    .map(
      (item) => `
        <tr data-type="level" data-name="${item.name}" class="${state.selectedLevelName === item.name ? "selected" : ""}">
          <td style="color: #8f7f7a; font-weight: 600;">${item.id !== undefined ? item.id : '-'}</td>
          <td>${item.name}</td>
          <td>${item.passRate}%</td>
        </tr>`
    )
    .join("");

  bindLevelRows();
  
  // 4. 更新表頭的升降冪 Icon 提示
  document.querySelectorAll('th[data-sort]').forEach(th => {
    const icon = th.querySelector('.sort-icon');
    if (!icon) return;
    if (th.dataset.sort === state.levelSortCol) {
      icon.textContent = state.levelSortAsc ? ' ↑' : ' ↓';
      icon.style.color = '#5d4d4a';
    } else {
      icon.textContent = ' ↕'; // 未選中時顯示預設符號
      icon.style.color = '#c6bcba';
    }
  });

  const nextLevel = filteredLevels.find((item) => item.name === state.selectedLevelName) || filteredLevels[0];
  if (nextLevel) {
    selectLevel(nextLevel.name, false);
  } else {
    els.detailTitle.textContent = "請先點選一個關卡";
    els.detailMetrics.innerHTML = "";
  }
}

function renderPlayerTable() {
  const query = state.playerSearch.trim().toLowerCase();
  const filteredPlayers = data.players.filter((item) =>
    item.name.toLowerCase().includes(query) ||
    item.favorite.toLowerCase().includes(query) ||
    item.status.toLowerCase().includes(query)
  );

  els.playerTable.innerHTML = filteredPlayers
    .map(
      (item) => `
        <tr data-type="player" data-name="${item.name}" class="${state.selectedPlayerName === item.name ? "selected" : ""}">
          <td>${item.name}</td>
          <td>${formatNumber(item.tokens)}</td>
          <td>${item.completed}</td>
          <td>${item.status}</td>
        </tr>`
    )
    .join("");

  bindPlayerRows();
  const nextPlayer = filteredPlayers.find((item) => item.name === state.selectedPlayerName) || filteredPlayers[0];
  if (nextPlayer) {
    selectPlayer(nextPlayer.name, false);
  } else {
    els.playerDetailTitle.textContent = "請先點選一個玩家";
    els.playerDetailMetrics.innerHTML = "";
  }
}

function bindLevelRows() {
  els.levelTable.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("click", () => {
      selectLevel(row.dataset.name);
    });
  });
}

function bindPlayerRows() {
  els.playerTable.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("click", () => {
      selectPlayer(row.dataset.name);
    });
  });
}

function selectLevel(name, updateTable = true) {
  const item = data.levels.find((level) => level.name === name);
  if (!item) return;
  state.selectedLevelName = item.name;
  els.detailTitle.textContent = `關卡：${item.name}`;
  
  // 以更豐富的網格版面呈現各項進階統計數據
  els.detailMetrics.innerHTML = `
    <!-- 基礎資料 -->
    <div class="metric-box"><span>關卡 ID / 難度</span><strong>#${item.id !== undefined ? item.id : '-'} / ${createBadge(item.difficulty)}</strong></div>
    <div class="metric-box"><span>通過率</span><strong>${item.passRate}%</strong></div>
    
    <div class="metric-box"><span>通過 / 未通過數</span><strong><span style="color:#5d8674">${item.passCount}</span> / <span style="color:#9d666f">${item.failCount}</span> 人</strong></div>
    <div class="metric-box"><span>當前停在此關 / 總抵達人數</span><strong><span style="color:#8a6d4a">${item.currentPlayers}</span> / <span style="color:#437699">${item.reachedPlayers}</span> 人</strong></div>
    
    <!-- 提交統計 (合併分行) -->
    <div class="metric-box"><span>總提交 / 平均提交</span><strong>${formatNumber(item.submissions)} / ${item.avgSubmissions} 次</strong></div>
    <div class="metric-box">
      <span>最多 / 最少提交玩家</span>
      <strong style="line-height: 1.6; margin-top: 10px; font-size: 1.1rem;">
        最多：${item.maxSubPlayer} <small style="font-size:0.8rem; color:#8f7f7a;">(${item.maxSubVal}次)</small><br>
        最少：${item.minSubPlayer} <small style="font-size:0.8rem; color:#8f7f7a;">(${item.minSubVal}次)</small>
      </strong>
    </div>

    <!-- 時間與 Token 統計 (合併分行) -->
    <div class="metric-box">
      <span>最快 / 最慢通關玩家</span>
      <strong style="line-height: 1.6; margin-top: 10px; font-size: 1.1rem;">
        最快：${item.fastestPlayer} <small style="font-size:0.8rem; color:#8f7f7a;">(${item.fastestTime}秒)</small><br>
        最慢：${item.slowestPlayer} <small style="font-size:0.8rem; color:#8f7f7a;">(${item.slowestTime}秒)</small>
      </strong>
    </div>
    <div class="metric-box">
      <span>消耗最多 / 最少 Token 玩家</span>
      <strong style="line-height: 1.6; margin-top: 10px; font-size: 1.1rem;">
        最多：${item.maxTokenPlayer} <small style="font-size:0.8rem; color:#8f7f7a;">(${formatNumber(item.maxTokenVal)})</small><br>
        最少：${item.minTokenPlayer} <small style="font-size:0.8rem; color:#8f7f7a;">(${formatNumber(item.minTokenVal)})</small>
      </strong>
    </div>
    
    <!-- AI 觸發次數 (橫跨兩格) -->
    <div class="metric-box" style="grid-column: span 2;">
      <span style="margin-bottom: 12px; display: block;">各 AI 功能觸發次數 (本關卡)</span>
      <div style="display: flex; justify-content: space-between; align-items: center; text-align: center; background: rgba(255, 255, 255, 0.4); border-radius: 12px; padding: 12px;">
        <div style="flex: 1; border-right: 1px solid rgba(214, 174, 160, 0.3);">
          <span style="display:block; font-size: 0.8rem; color:#8f7f7a;">玩家提問</span>
          <strong style="color:#437699; font-size: 1.2rem;">${item.aiAskCount}</strong>
        </div>
        <div style="flex: 1; border-right: 1px solid rgba(214, 174, 160, 0.3);">
          <span style="display:block; font-size: 0.8rem; color:#8f7f7a;">主動關懷</span>
          <strong style="color:#437699; font-size: 1.2rem;">${item.aiProactiveCount}</strong>
        </div>
        <div style="flex: 1; border-right: 1px solid rgba(214, 174, 160, 0.3);">
          <span style="display:block; font-size: 0.8rem; color:#8f7f7a;">即時偵測</span>
          <strong style="color:#437699; font-size: 1.2rem;">${item.aiDetectCount}</strong>
        </div>
        <div style="flex: 1; border-right: 1px solid rgba(214, 174, 160, 0.3);">
          <span style="display:block; font-size: 0.8rem; color:#8f7f7a;">錯題分析</span>
          <strong style="color:#437699; font-size: 1.2rem;">${item.aiScaffoldCount}</strong>
        </div>
        <div style="flex: 1;">
          <span style="display:block; font-size: 0.8rem; color:#8f7f7a;">自我反思</span>
          <strong style="color:#437699; font-size: 1.2rem;">${item.aiReflexionCount}</strong>
        </div>
      </div>
    </div>
  `;
  
  if (updateTable && state.view === "level") {
    renderLevelTable();
  }
}

function selectPlayer(name, updateTable = true) {
  const item = data.players.find((player) => player.name === name);
  if (!item) return;
  state.selectedPlayerName = item.name;
  els.playerDetailTitle.textContent = `玩家：${item.name}`;
  els.playerDetailMetrics.innerHTML = `
    <div class="metric-box"><span>累積 token</span><strong>${formatNumber(item.tokens)}</strong></div>
    <div class="metric-box"><span>完成關卡</span><strong>${item.completed}</strong></div>
    <div class="metric-box"><span>連續登入</span><strong>${item.streak} 天</strong></div>
    <div class="metric-box"><span>最常練習</span><strong>${item.favorite}</strong></div>
  `;
  if (updateTable && state.view === "player") {
    renderPlayerTable();
  }
}

function drawRoundedRect(ctx, x, y, w, h, r, fillStyle) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

function drawTrendChart() {
  const canvas = els.trendChart;
  const ctx = canvas.getContext("2d");

  // 如果已經有圖表實例，先銷毀它，避免 WebSocket 收到新資料時圖表重疊
  if (trendChartInstance) {
    trendChartInstance.destroy();
  }

  // 只取 token 的數據與月份標籤
  const values = data.trend.tokens;
  const labels = data.trend.labels;

  // 建立漸層填滿背景 (還原您原本的樣式)
  const gradient = ctx.createLinearGradient(0, 0, 0, 320);
  gradient.addColorStop(0, "rgba(247, 182, 194, 0.42)");
  gradient.addColorStop(1, "rgba(214, 235, 251, 0.06)");

  trendChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Token',
        data: values,
        borderColor: '#e6aeb8', // 原本線條的顏色
        backgroundColor: gradient,
        borderWidth: 3,
        pointBackgroundColor: '#ffffff',
        pointBorderColor: '#e6aeb8',
        pointRadius: 4, // 點的大小
        pointHoverRadius: 6, // 滑鼠懸停時點放大的大小
        fill: true, // 啟用下方填滿
        tension: 0 // 設為 0 維持直線，若想改為平滑曲線可設為 0.3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          display: false // 隱藏圖例，維持原本乾淨的樣式
        },
        tooltip: {
          enabled: true,
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          titleColor: '#8f7f7a',
          bodyColor: '#5d4d4a',
          borderColor: 'rgba(214, 174, 160, 0.3)',
          borderWidth: 1,
          displayColors: false,
          padding: 10,
          callbacks: {
            label: function(context) {
              // 加上千位數逗號
              return '消耗量: ' + new Intl.NumberFormat("zh-TW").format(context.parsed.y);
            }
          }
        }
      },
      scales: {
        x: {
          grid: {
            display: false // 隱藏 X 軸垂直網格線
          },
          ticks: {
            color: '#8f7f7a'
          }
        },
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(189, 171, 164, 0.18)' // 原本水平網格線的顏色
          },
          ticks: {
            color: '#8f7f7a',
            callback: function(value) {
              return new Intl.NumberFormat("zh-TW").format(value); // Y軸數字加上千位數逗號
            }
          }
        }
      }
    }
  });
}

function drawDifficultyChart() {
  const canvas = els.difficultyChart;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = 320;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  ctx.clearRect(0, 0, width, height);

  const centerX = width / 2;
  const centerY = 150;
  const radius = Math.min(width, height) * 0.28;
  const total = data.difficulty.reduce((sum, item) => sum + item.value, 0);
  let start = -Math.PI / 2;

  data.difficulty.forEach((item) => {
    const slice = (item.value / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.arc(centerX, centerY, radius, start, start + slice);
    ctx.closePath();
    ctx.fillStyle = item.color;
    ctx.fill();
    start += slice;
  });

  ctx.beginPath();
  ctx.arc(centerX, centerY, radius * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = "#08111d";
  ctx.fill();

  ctx.fillStyle = "#7a6661";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 28px Segoe UI, sans-serif";
  ctx.fillText(data.summary.activeLevels.toString(), centerX, centerY - 8);
  ctx.font = "14px Segoe UI, sans-serif";
  ctx.fillStyle = "#a48f88";
  ctx.fillText("關卡", centerX, centerY + 20);

  const legendY = 250;
  data.difficulty.forEach((item, index) => {
    const x = 28 + index * ((width - 56) / 3);
    drawRoundedRect(ctx, x, legendY, 14, 14, 6, item.color);
    ctx.fillStyle = "#e8f1fb";
    ctx.textAlign = "left";
    ctx.fillText(item.label, x + 22, legendY + 7);
  });
}

function renderCharts() {
  drawTrendChart();
  drawDifficultyChart();
}

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
    setActiveView(link.dataset.view);
  });
});

els.levelSearchInput.addEventListener("input", (event) => {
  state.levelSearch = event.target.value;
  if (state.view === "level") {
    renderLevelTable();
  }
});

els.playerSearchInput.addEventListener("input", (event) => {
  state.playerSearch = event.target.value;
  if (state.view === "player") {
    renderPlayerTable();
  }
});


// 綁定關卡表格的排序點擊事件
document.querySelectorAll('th[data-sort]').forEach(th => {
  th.addEventListener("click", () => {
    const col = th.dataset.sort;
    if (state.levelSortCol === col) {
      state.levelSortAsc = !state.levelSortAsc; // 相同欄位則切換升降冪
    } else {
      state.levelSortCol = col;
      state.levelSortAsc = true; // 切換新欄位預設為升冪
    }
    renderLevelTable(); // 重新渲染表格
  });
});

initDashboard();