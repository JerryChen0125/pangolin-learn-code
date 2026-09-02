let data = null;

const state = {
  view: "overview",
  levelSearch: "",
  playerSearch: "",
  trendMetric: "tokens",
  selectedLevelName: null,
  selectedPlayerName: null,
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
  trendMetric: document.getElementById("trendMetric"),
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
  const filteredLevels = data.levels.filter((item) =>
    item.name.toLowerCase().includes(query) || item.difficulty.includes(query)
  );

  els.levelTable.innerHTML = filteredLevels
    .map(
      (item) => `
        <tr data-type="level" data-name="${item.name}" class="${state.selectedLevelName === item.name ? "selected" : ""}">
          <td>${item.name}</td>
          <td>${createBadge(item.difficulty)}</td>
          <td>${item.passRate}%</td>
          <td>${formatNumber(item.avgToken)}</td>
        </tr>`
    )
    .join("");

  bindLevelRows();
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
  els.detailMetrics.innerHTML = `
    <div class="metric-box"><span>難度</span><strong>${createBadge(item.difficulty)}</strong></div>
    <div class="metric-box"><span>通過率</span><strong>${item.passRate}%</strong></div>
    <div class="metric-box"><span>平均 token</span><strong>${formatNumber(item.avgToken)}</strong></div>
    <div class="metric-box"><span>提交次數</span><strong>${formatNumber(item.submissions)}</strong></div>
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
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = 320;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(0, 0, width, height);

  const padding = { top: 28, right: 24, bottom: 44, left: 56 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const values = data.trend[state.trendMetric];
  const max = Math.max(...values) * 1.1;
  const min = 0;

  ctx.strokeStyle = "rgba(189, 171, 164, 0.18)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (chartHeight / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#8f7f7a";
  ctx.font = "12px Segoe UI, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i += 1) {
    const value = Math.round(max - ((max - min) / 4) * i);
    const y = padding.top + (chartHeight / 4) * i;
    ctx.fillText(formatNumber(value), padding.left - 10, y);
  }

  const stepX = chartWidth / (values.length - 1);
  const points = values.map((value, index) => ({
    x: padding.left + index * stepX,
    y: padding.top + chartHeight - ((value - min) / (max - min)) * chartHeight,
  }));

  const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
  gradient.addColorStop(0, "rgba(247, 182, 194, 0.42)");
  gradient.addColorStop(1, "rgba(214, 235, 251, 0.06)");

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  points.forEach((point) => ctx.lineTo(point.x, point.y));
  ctx.lineTo(points[points.length - 1].x, padding.top + chartHeight);
  ctx.lineTo(points[0].x, padding.top + chartHeight);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  points.forEach((point) => ctx.lineTo(point.x, point.y));
  ctx.strokeStyle = "#e6aeb8";
  ctx.lineWidth = 3;
  ctx.stroke();

  points.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = index === points.length - 1 ? "#f8c98e" : "#ffffff";
    ctx.fill();
  });

  ctx.fillStyle = "#8f7f7a";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  data.trend.labels.forEach((label, index) => {
    const x = padding.left + index * stepX;
    ctx.fillText(label, x, height - 30);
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

els.trendMetric.addEventListener("change", (event) => {
  state.trendMetric = event.target.value;
  renderCharts();
});

initDashboard();