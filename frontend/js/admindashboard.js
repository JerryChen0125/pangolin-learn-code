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
  adminCount: document.getElementById("adminCount"),
  aiTokenCount: document.getElementById("aiTokenCount"),
  avgTokenPerUser: document.getElementById("avgTokenPerUser"),
  topLevelName: document.getElementById("topLevelName"),
  topPlayerName: document.getElementById("topPlayerName"),
  completionRate: document.getElementById("completionRate"),
  chatCount: document.getElementById("chatCount"),
  heroHighlight: document.getElementById("heroHighlight"),
  levelTable: document.getElementById("levelTable"),
  playerTable: document.getElementById("playerTable"),
  levelSearchInput: document.getElementById("levelSearchInput"),
  playerSearchInput: document.getElementById("playerSearchInput"),
  detailTitle: document.getElementById("detailTitle"),
  detailMetrics: document.getElementById("detailMetrics"),
  playerDetailTitle: document.getElementById("playerDetailTitle"),
  playerDetailMetrics: document.getElementById("playerDetailMetrics"),
  trendMetric: document.getElementById("trendMetric"),
  refreshBtn: document.getElementById("refreshBtn"),
  exportBtn: document.getElementById("exportBtn"),
  trendChart: document.getElementById("trendChart"),
  difficultyChart: document.getElementById("difficultyChart"),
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
  els.totalUsers.textContent = formatNumber(data.summary.totalUsers);
  els.totalTokens.textContent = formatNumber(data.summary.totalTokens);
  els.totalSubmissions.textContent = formatNumber(data.summary.totalSubmissions);
  els.overallCompletion.textContent = formatPercent(data.summary.overallCompletion);
  els.activeLevels.textContent = formatNumber(data.summary.activeLevels);
  els.adminCount.textContent = formatNumber(data.summary.adminCount);
  els.aiTokenCount.textContent = formatNumber(data.summary.aiTokenCount);
  els.avgTokenPerUser.textContent = formatNumber(Math.round(data.summary.totalTokens / data.summary.totalUsers));

  const topLevel = [...data.levels].sort((a, b) => b.submissions - a.submissions)[0];
  const topPlayer = [...data.players].sort((a, b) => b.tokens - a.tokens)[0];
  els.topLevelName.textContent = topLevel.name;
  els.topPlayerName.textContent = topPlayer.name;
  els.completionRate.textContent = formatPercent(data.summary.overallCompletion);
  els.chatCount.textContent = formatNumber(data.summary.chatCount);
  els.heroHighlight.textContent = `目前最熱門關卡是「${topLevel.name}」，最活躍玩家是 ${topPlayer.name}`;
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

function exportSummary() {
  const summary = {
    totalUsers: data.summary.totalUsers,
    totalTokens: data.summary.totalTokens,
    totalSubmissions: data.summary.totalSubmissions,
    overallCompletion: data.summary.overallCompletion,
    topLevel: [...data.levels].sort((a, b) => b.submissions - a.submissions)[0].name,
    topPlayer: [...data.players].sort((a, b) => b.tokens - a.tokens)[0].name,
  };
  console.log("Admin dashboard summary:", summary);
  alert("摘要已輸出到 console。");
}

function refreshView() {
  setSummary();
  if (state.view === "overview") {
    renderCharts();
  }
  if (state.view === "level") {
    renderLevelTable();
  }
  if (state.view === "player") {
    renderPlayerTable();
  }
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

// 讓「更新視圖」按鈕被點擊時，重新去資料庫抓最新的數據
els.refreshBtn.addEventListener("click", initDashboard);

// 網頁剛載入時，第一步先去抓資料，而不是直接畫圖
// 把原本的 setActiveView("overview") 和 refreshView() 刪掉，改成下面這行：
initDashboard();

async function initDashboard() {
  try {
    // 透過 fetch 呼叫我們剛剛寫好的後台 API
    const response = await fetch('http://localhost:5000/api/admin/dashboard', {
        credentials: 'include' // 必須帶上 Cookie，讓後端知道你是 admin
    });
    
    // 如果後端回傳 401 (未登入) 或 403 (權限不足不是 admin)
    if (response.status === 401 || response.status === 403) {
        alert("權限不足或登入已過期，即將返回首頁");
        window.location.href = "/login.html";
        return;
    }
    
    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    // 將後端回傳的真實資料覆蓋掉全域變數 data
    data = await response.json();
    
    // 資料載入完成後，執行原本的畫面渲染邏輯
    setActiveView("overview");
    refreshView();
    
  } catch (error) {
    console.error("無法載入儀表板資料:", error);
    alert("伺服器連線失敗，請確認後端已啟動並登入管理員帳號");
  }
}