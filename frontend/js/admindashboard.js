let data = null;
let trendChartInstance = null;

const state = {
  view: "overview",
  levelSearch: "",
  playerSearch: "",
  playerPage: 1,
  playerPageSize: 10,
  chatSearch: "",
  chatPage: 1,
  selectedLevelName: null,
  selectedPlayerName: null,
  levelSortCol: "id",
  levelSortAsc: true,
  playerSortCol: "lastActive",
  playerSortAsc: false,
  backupPassword: null // 用來暫存已驗證的備份密碼
};

const els = {
  overviewView: document.getElementById("overviewView"),
  levelView: document.getElementById("levelView"),
  playerView: document.getElementById("playerView"),
  chatView: document.getElementById("chatView"),
  totalUsers: document.getElementById("totalUsers"),
  totalTokens: document.getElementById("totalTokens"),
  totalSubmissions: document.getElementById("totalSubmissions"),
  overallCompletion: document.getElementById("overallCompletion"),
  activeLevels: document.getElementById("activeLevels"),
  chatCount: document.getElementById("chatCount"),
  levelTable: document.getElementById("levelTable"),
  playerTable: document.getElementById("playerTable"),
  playerPageInfo: document.getElementById("playerPageInfo"),
  playerResultCount: document.getElementById("playerResultCount"),
  playerPrevPage: document.getElementById("playerPrevPage"),
  playerNextPage: document.getElementById("playerNextPage"),
  chatPlayerTable: document.getElementById("chatPlayerTable"),
  chatSearchInput: document.getElementById("chatSearchInput"),
  chatPageInfo: document.getElementById("chatPageInfo"),
  chatResultCount: document.getElementById("chatResultCount"),
  chatPrevPage: document.getElementById("chatPrevPage"),
  chatNextPage: document.getElementById("chatNextPage"),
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
  // --- 系統備份與還原 ---
  backupView: document.getElementById("backupView"),
  backupTable: document.getElementById("backupTable"),
  autoBackupEnable: document.getElementById("autoBackupEnable"),
  autoBackupTime: document.getElementById("autoBackupTime"),
  btnSaveConfig: document.getElementById("btnSaveConfig"),
  btnManualBackup: document.getElementById("btnManualBackup"),
  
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

function escapePlayerText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

// 後端的日期字串已轉成台北時間，轉回有時區的日期後再計算相對時間
function formatRecentTime(time, emptyText) {
  if (!time || time === "尚未活動" || time === "尚無對話") return emptyText;
  const date = new Date(`${time.replace(' ', 'T')}+08:00`);
  if (Number.isNaN(date.getTime())) return time;
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 0) return time;
  if (minutes < 1) return "剛剛";
  if (minutes < 60) return `${minutes} 分鐘前`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小時前`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)} 天前`;
  return time.slice(0, 10);
}

async function setActiveView(view) {
  state.view = view;
  document.querySelectorAll(".nav-link").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === view);
  });
  
  els.overviewView.classList.toggle("is-hidden", view !== "overview");
  els.levelView.classList.toggle("is-hidden", view !== "level");
  els.playerView.classList.toggle("is-hidden", view !== "player");
  els.chatView.classList.toggle("is-hidden", view !== "chats");
  els.backupView.classList.toggle("is-hidden", view !== "backup");

  // 如果切換到備份頁面，則執行讀取備份檔案清單的函式
  if (view === "backup") {
    loadBackupData();
  }

  if (!data) return; // 新增防呆
  
  if (view === "overview") {
    renderCharts();
  } else if (view === "level" || view === "player" || view === "chats") {
    // 切換分頁時，透過 HTTP 取得最新的關卡與玩家資料
    try {
      const res = await fetch("/api/admin/dashboard", {
        credentials: "include"
      });
      
      if (res.ok) {
        const freshData = await res.json();
        // 將最新的陣列資料覆蓋回全域的 data 物件中
        if (freshData.levels) data.levels = freshData.levels;
        if (freshData.players) data.players = freshData.players;
      }
    } catch (err) {
      console.error("無法取得最新列表資料", err);
    }

    if (view === "level") {
      renderLevelTable();
    }
    if (view === "player") {
      renderPlayerTable();
    }
    if (view === "chats") {
      renderChatPlayerTable();
    }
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
function setupAdminWebSocket() {
  // 將連線網址強制指向後端 5000 port 的安全通道 (已改為 Nginx 動態轉發)
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws/admin`;
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log("🔗 管理員戰情室 WebSocket 已連線");
  };

  ws.onmessage = (event) => {
    try {
      const socketData = JSON.parse(event.data);
      
      // 初始載入接收全部資料
      if (socketData.type === 'init') {
        data = socketData.payload;
        setSummary();
        setActiveView("overview");
      } 
      // 有學生動作時，疊加新數據與動態牆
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
  
  // 排版優化：加入底部分隔線與適當間距
  li.style.cssText = "padding: 12px 0; border-bottom: 1px dashed rgba(214, 174, 160, 0.4); display: flex; flex-direction: column; gap: 6px;";
  
  const timeStr = new Date().toLocaleTimeString('zh-TW', { hour12: false, hour: '2-digit', minute: '2-digit', second:'2-digit' });
  
  // 雙行式排版：上行 (玩家 + 時間) / 下行 (事件內容)
  li.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; color: var(--muted);">
      <strong style="color: #437699; font-size: 0.85rem;"> ${escapePlayerText(payload.username)}</strong>
      <span style="font-family: monospace;">${timeStr}</span>
    </div>
    <div style="font-size: 0.9rem; color: var(--text-title); line-height: 1.5; word-break: break-word;">
      ${escapePlayerText(payload.event)}
    </div>
  `;
  
  list.insertBefore(li, list.firstChild);
  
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

  // 複製一份資料來進行排序
  let sortedLevels = [...data.levels].sort((a, b) => {
    let valA = a[state.levelSortCol];
    let valB = b[state.levelSortCol];
    
    // 數值比較
    if (valA < valB) return state.levelSortAsc ? -1 : 1;
    if (valA > valB) return state.levelSortAsc ? 1 : -1;
    return 0;
  });

  // 進行搜尋過濾
  const filteredLevels = sortedLevels.filter((item) =>
    item.name.toLowerCase().includes(query) || item.difficulty.includes(query)
  );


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
  
  // 更新表頭的升降冪 Icon 提示
  document.querySelectorAll('#levelView th[data-sort]').forEach(th => {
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

  const sortedPlayers = [...data.players].sort((a, b) => {
    const col = state.playerSortCol;
    const valA = col === "lastActive" && a.lastActive === "尚未活動" ? "" : a[col];
    const valB = col === "lastActive" && b.lastActive === "尚未活動" ? "" : b[col];
    if (col === "correctRate") {
      const emptyA = !a.totalSubmissions;
      const emptyB = !b.totalSubmissions;
      if (emptyA !== emptyB) return emptyA ? 1 : -1;
    }
    if (valA < valB) return state.playerSortAsc ? -1 : 1;
    if (valA > valB) return state.playerSortAsc ? 1 : -1;
    return 0;
  });

  const filteredPlayers = sortedPlayers.filter(item =>
    item.name.toLowerCase().includes(query)
  );
  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / state.playerPageSize));
  state.playerPage = Math.min(Math.max(1, state.playerPage), totalPages);
  const start = (state.playerPage - 1) * state.playerPageSize;
  const pagePlayers = filteredPlayers.slice(start, start + state.playerPageSize);

  els.playerTable.innerHTML = pagePlayers.map(item => `
    <tr data-uid="${item.user_id}" class="${state.selectedPlayerName === item.name ? "selected" : ""}" tabindex="0" role="button">
      <td><strong>${escapePlayerText(item.name)}</strong></td>
      <td title="台北時間：${escapePlayerText(item.lastActive)}">${escapePlayerText(formatRecentTime(item.lastActive, "尚未提交"))}</td>
      <td>${item.totalSubmissions ? `
        <span class="player-rate">
          ${Number(item.correctRate).toFixed(1)}%
          <span class="player-rate-bar"><span style="width: ${Math.max(0, Math.min(100, Number(item.correctRate)))}%"></span></span>
        </span>` : "—"}</td>
      <td>${formatNumber(item.tokens)}</td>
      <td>${formatNumber(item.completed)}</td>
      <td>${formatNumber(item.totalSubmissions)}</td>
    </tr>
  `).join("") || '<tr><td colspan="6" style="text-align:center; color:var(--muted);">沒有符合條件的玩家</td></tr>';

  els.playerResultCount.textContent = `符合條件：${filteredPlayers.length} 位`;
  els.playerPageInfo.textContent = `第 ${state.playerPage} / ${totalPages} 頁`;
  els.playerPrevPage.disabled = state.playerPage === 1;
  els.playerNextPage.disabled = state.playerPage === totalPages;
  bindPlayerRows();

  document.querySelectorAll('#playerView th[data-sort]').forEach(th => {
    const icon = th.querySelector('.sort-icon');
    if (!icon) return;
    if (th.dataset.sort === state.playerSortCol) {
      icon.textContent = state.playerSortAsc ? ' ↑' : ' ↓';
      icon.style.color = '#5d4d4a';
    } else {
      icon.textContent = ' ↕';
      icon.style.color = '#c6bcba';
    }
  });
}

function renderChatPlayerTable() {
  const query = state.chatSearch.trim().toLowerCase();
  const filteredPlayers = [...data.players]
    .filter(item => item.chatCount > 0 && item.name.toLowerCase().includes(query))
    .sort((a, b) => b.lastChatAt.localeCompare(a.lastChatAt));
  const pageSize = state.playerPageSize;
  const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / pageSize));
  state.chatPage = Math.min(Math.max(1, state.chatPage), totalPages);
  const start = (state.chatPage - 1) * pageSize;
  const pagePlayers = filteredPlayers.slice(start, start + pageSize);

  els.chatPlayerTable.innerHTML = pagePlayers.map(item => `
    <tr>
      <td><strong>${escapePlayerText(item.name)}</strong></td>
      <td>${formatNumber(item.chatCount)} 則</td>
      <td title="台北時間：${escapePlayerText(item.lastChatAt)}">${escapePlayerText(formatRecentTime(item.lastChatAt, "尚無對話"))}</td>
      <td><button type="button" class="ghost-btn btn-view-player-chat" data-uid="${item.user_id}">查看對話</button></td>
    </tr>
  `).join("") || '<tr><td colspan="4" style="text-align:center; color:var(--muted);">沒有符合條件的對話紀錄</td></tr>';

  els.chatResultCount.textContent = `符合條件：${filteredPlayers.length} 位`;
  els.chatPageInfo.textContent = `第 ${state.chatPage} / ${totalPages} 頁`;
  els.chatPrevPage.disabled = state.chatPage === 1;
  els.chatNextPage.disabled = state.chatPage === totalPages;
}

function bindLevelRows() {
  els.levelTable.querySelectorAll("tr").forEach((row) => {
    row.addEventListener("click", () => {
      selectLevel(row.dataset.name);
    });
  });
}

function bindPlayerRows() {
  els.playerTable.querySelectorAll("tr[data-uid]").forEach((row) => {
    row.addEventListener("click", () => {
      selectPlayer(row.dataset.uid);
    });
    row.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectPlayer(row.dataset.uid);
      }
    });
  });
}

function selectLevel(name, updateTable = true) {
  const item = data.levels.find((level) => level.name === name);
  if (!item) return;
  state.selectedLevelName = item.name;
  els.detailTitle.textContent = `關卡：${item.name}`;
  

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

function selectPlayer(userId, updateTable = true) {
  const item = data.players.find((player) => String(player.user_id) === String(userId));
  if (!item) return;
  state.selectedPlayerName = item.name;
  els.playerDetailTitle.textContent = `玩家：${item.name}`;
  

  els.playerDetailMetrics.innerHTML = `
    <!-- 基礎資料 -->
    <div class="metric-box"><span>加入日期</span><strong>${item.joinDate}</strong></div>
    <div class="metric-box"><span>最近提交時間</span><strong>${item.lastActive}</strong></div>
    
    <!-- 遊戲進度與資產 -->
    <div class="metric-box"><span>完成關卡數</span><strong><span style="color:#5d8674">${item.completed}</span> 關</strong></div>
    <div class="metric-box">
      <span>資產狀況</span>
      <strong style="line-height: 1.6; margin-top: 10px; font-size: 1.1rem;">
        花瓣：<span style="color:#d81b60">${formatNumber(item.petals)}</span> <br>
        肥料：<span style="color:#8a6d4a">${formatNumber(item.fertilizer)}</span> 
      </strong>
    </div>

    <!-- 學習與求救數據 -->
    <div class="metric-box">
      <span>總提交 / 錯誤率</span>
      <strong style="line-height: 1.6; margin-top: 10px; font-size: 1.1rem;">
        提交：${formatNumber(item.totalSubmissions)} 次<br>
        錯誤：<span style="color:#9d666f">${item.errorRate}%</span>
      </strong>
    </div>
    <div class="metric-box">
      <span>主動發問 / 總 Token</span>
      <strong style="line-height: 1.6; margin-top: 10px; font-size: 1.1rem;">
        發問：${formatNumber(item.aiAskCount)} 次<br>
        消耗：<span style="color:#437699">${formatNumber(item.tokens)}</span>
      </strong>
    </div>

  `;
  
  // 開啟玩家詳情視窗
  document.getElementById("playerDetailModal").style.display = "flex";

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

  // 建立漸層填滿背景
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
        borderColor: '#e6aeb8', 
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
          display: false 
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
            color: 'rgba(189, 171, 164, 0.18)' 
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
function escapeAuditHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}
document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", async (event) => {
    event.preventDefault();
    const targetView = link.dataset.view;

    //  攔截：如果點擊的是備份頁面，且尚未驗證過密碼
    if (targetView === "backup" && !state.backupPassword) {
      const pwd = prompt("請輸入系統備份與還原專用密碼：");
      if (!pwd) return; // 按下取消

      try {
        const res = await fetch("/api/admin/backups/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ password: pwd })
        });
        
        if (!res.ok) {
          alert("備份專用密碼錯誤，拒絕存取！");
          return; // 密碼錯誤，中斷切換畫面
        }
        
        state.backupPassword = pwd; // 驗證成功，暫存密碼
      } catch (err) {
        alert("伺服器連線異常");
        return;
      }
    }

    document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
    setActiveView(targetView);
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
  state.playerPage = 1;
  if (state.view === "player") {
    renderPlayerTable();
  }
});

els.chatSearchInput.addEventListener("input", event => {
  state.chatSearch = event.target.value;
  state.chatPage = 1;
  if (state.view === "chats") renderChatPlayerTable();
});

els.playerPrevPage.addEventListener("click", () => {
  state.playerPage--;
  renderPlayerTable();
});

els.playerNextPage.addEventListener("click", () => {
  state.playerPage++;
  renderPlayerTable();
});

els.chatPrevPage.addEventListener("click", () => {
  state.chatPage--;
  renderChatPlayerTable();
});

els.chatNextPage.addEventListener("click", () => {
  state.chatPage++;
  renderChatPlayerTable();
});


// 綁定關卡表格的排序點擊事件
document.querySelectorAll('#levelView th[data-sort]').forEach(th => {
  th.addEventListener("click", () => {
    const col = th.dataset.sort;
    if (state.levelSortCol === col) {
      state.levelSortAsc = !state.levelSortAsc; // 相同欄位則切換升降冪
    } else {
      state.levelSortCol = col;
      state.levelSortAsc = true; // 切換新欄位預設為升冪
    }
    renderLevelTable(); 
  });
});
// 綁定玩家表格的排序點擊事件
document.querySelectorAll('#playerView th[data-sort]').forEach(th => {
  th.addEventListener("click", () => {
    const col = th.dataset.sort;
    if (state.playerSortCol === col) {
      state.playerSortAsc = !state.playerSortAsc; // 相同欄位則切換升降冪
    } else {
      state.playerSortCol = col;
      state.playerSortAsc = false; // 切換新欄位預設為降冪 
    }
    state.playerPage = 1;
    renderPlayerTable(); 
  });
});

initDashboard();

// 綁定「查看對話紀錄」按鈕事件 (使用事件委派，因為按鈕是動態生成的)
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.btn-view-player-chat');
  if (!btn) return;

  const uid = btn.dataset.uid;
  const player = data.players.find(item => String(item.user_id) === String(uid));
  const uname = player ? player.name : `玩家 #${uid}`;
  
  document.getElementById('chatModalTitle').textContent = `與 ${uname} 的對話紀錄`;
  const chatContainer = document.getElementById('chatModalContent');
  
  chatContainer.style.padding = '0';
  chatContainer.style.flexDirection = 'row'; 
  chatContainer.style.gap = '0';
  chatContainer.style.overflow = 'hidden'; 
  
  chatContainer.innerHTML = '<div style="width: 100%; padding: 24px; text-align: center; color: var(--muted); font-weight: bold;">努力翻找記憶中...</div>';
  document.getElementById('chatModal').style.display = 'flex';
  
  try {
    const res = await fetch(`/api/admin/player/${uid}/chats`, {
      credentials: 'include'
    });
    const chatData = await res.json();
    
    if (chatData.success) {
      if (chatData.chats.length === 0) {
        chatContainer.innerHTML = '<div style="width: 100%; padding: 24px; text-align: center; color: var(--muted);">該玩家目前還沒有跟穿山甲聊過天喔！</div>';
        return;
      }
      
      const tree = {};
      chatData.chats.forEach(chat => {
        const levelKey = `關卡 #${chat.level_id}：${chat.level_title}`;
        const dateKey = chat.time.split(' ')[0]; 
        
        if (!tree[levelKey]) tree[levelKey] = {};
        if (!tree[levelKey][dateKey]) tree[levelKey][dateKey] = [];
        
        tree[levelKey][dateKey].push(chat);
      });

      chatContainer.innerHTML = `
        <div style="width: 35%; border-right: 1px solid var(--panel-border); background: #fff; overflow-y: auto; display: flex; flex-direction: column;" id="chatSidebar">
        </div>
        <div style="width: 65%; background: #fdfaf7; overflow-y: auto; position: relative;" id="chatDetail">
          <div style="height: 100%; display: flex; align-items: center; justify-content: center; color: var(--muted); font-weight: bold; font-size: 1.1rem;">
            請從左側選擇要查看的關卡與日期
          </div>
        </div>
      `;

      const sidebar = document.getElementById('chatSidebar');
      const detail = document.getElementById('chatDetail');

      for (const [levelKey, datesObj] of Object.entries(tree)) {
        const levelGroup = document.createElement('div');
        levelGroup.style.borderBottom = '1px solid #f0e6e4';
        
        const levelBtn = document.createElement('button');
        levelBtn.innerHTML = `${levelKey}`;
        levelBtn.style.cssText = "width: 100%; text-align: left; padding: 16px; background: #fafafa; border: none; font-weight: bold; cursor: pointer; color: var(--text-title); font-size: 0.95rem; display: flex; justify-content: space-between;";
        
        const datesContainer = document.createElement('div');
        datesContainer.style.display = 'none';
        datesContainer.style.background = '#fff';
        
        levelBtn.onclick = () => {
          const isHidden = datesContainer.style.display === 'none';
          datesContainer.style.display = isHidden ? 'block' : 'none';
          levelBtn.style.background = isHidden ? '#fdfaf7' : '#fafafa';
        };

        for (const [dateKey, msgs] of Object.entries(datesObj)) {
          const dateBtn = document.createElement('button');
          dateBtn.innerHTML = `${dateKey} <span style="font-size:0.8rem; color:var(--muted); background:#f0f0f0; padding:2px 8px; border-radius:12px;">${msgs.length} 則</span>`;
          dateBtn.style.cssText = "width: 100%; text-align: left; padding: 12px 16px 12px 32px; background: transparent; border: none; border-bottom: 1px dashed #f0e6e4; cursor: pointer; font-size: 0.9rem; color: var(--text); display: flex; justify-content: space-between; align-items: center; transition: background 0.2s;";
          
          dateBtn.onmouseover = () => { if(dateBtn.dataset.active !== 'true') dateBtn.style.background = '#fff4f6'; };
          dateBtn.onmouseout = () => { if(dateBtn.dataset.active !== 'true') dateBtn.style.background = 'transparent'; };

          dateBtn.onclick = () => {
            sidebar.querySelectorAll('button').forEach(b => {
              b.dataset.active = 'false';
              b.style.background = b.innerHTML.includes('則') ? 'transparent' : b.style.background;
              b.style.fontWeight = b.innerHTML.includes('則') ? 'normal' : 'bold';
            });
            dateBtn.dataset.active = 'true';
            dateBtn.style.background = '#ffe4e8';
            dateBtn.style.fontWeight = 'bold';

            detail.innerHTML = `
              <div style="position: sticky; top: 0; background: rgba(253, 250, 247, 0.95); backdrop-filter: blur(4px); padding: 20px 24px; border-bottom: 2px solid var(--panel-border); z-index: 10;">
                <h3 style="margin: 0; color: #d81b60; font-size: 1.1rem;">${levelKey}</h3>
                <div style="color: var(--muted); font-size: 0.85rem; margin-top: 4px;">對話日期：${dateKey}</div>
              </div>
              <div style="padding: 24px;">
                ${msgs.map(chat => {
                  const isAI = chat.role === 'ai';
                  const roleColor = isAI ? '#d81b60' : '#3b82f6';
                  const roleName = isAI ? '穿山甲' : '玩家';
                  const timeOnly = chat.time.split(' ')[1]; 

                  let cleanMsg = chat.message.replace(/<br>/g, '\n');
                  if (!isAI && cleanMsg.endsWith('...')) {
                    cleanMsg = cleanMsg.slice(0, -3);
                  }
                  const auditHtml = !isAI ? "" : `
                    <details class="ai-code-audit" style="margin-top: 12px; padding: 12px; background: #fff7ed; border: 1px solid #e6d5c3; border-radius: 12px;">
                      <summary style="cursor: pointer; font-weight: bold; color: #8b6d51;">
                        查看玩家提問時的程式碼
                      </summary>
                      ${
                        chat.code_snapshot == null
                          ? `<p style="color: #8f7f7a;">此則為舊紀錄，當時沒有保存程式碼。</p>`
                          : `
                            <p style="font-weight: bold;">AI 實際看到的程式碼</p>
                            <pre style="overflow-x: auto; padding: 12px; background: #fdfaf7; border-radius: 8px;"><code>${escapeAuditHtml(chat.ai_seen_code || "當時沒有輸入程式碼")}</code></pre>

                            ${
                              chat.code_snapshot !== chat.ai_seen_code
                                ? `
                                  <p style="font-weight: bold;">玩家當時的完整程式碼</p>
                                  <pre style="overflow-x: auto; padding: 12px; background: #fdfaf7; border-radius: 8px;"><code>${escapeAuditHtml(chat.code_snapshot)}</code></pre>
                                `
                                : ""
                            }

                            <p style="font-weight: bold;">當次編譯診斷</p>
                            <pre style="overflow-x: auto; white-space: pre-wrap; padding: 12px; background: #fdfaf7; border-radius: 8px;">${escapeAuditHtml(chat.ai_seen_error || "無明顯報錯")}</pre>
                          `
                      }
                    </details>
                  `;
                  return `
                    <div style="border-bottom: 1px solid #e2d8d5; padding-bottom: 6px; margin-bottom: 6px;">
                      <div style="font-size: 0.85rem; color: var(--muted); margin-bottom: 2px; display: flex; align-items: center; gap: 8px;">
                        <strong style="color: ${roleColor};">${roleName}</strong>
                        <span>|</span>
                        <span style="font-family: monospace;">${timeOnly}</span>
                      </div>
                      <div style="font-size: 0.95rem; line-height: 1.4; color: var(--text-title); white-space: pre-wrap; word-break: break-all;">${escapeAuditHtml(cleanMsg.trim())}</div>
                      ${auditHtml}
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          };
          
          datesContainer.appendChild(dateBtn);
        }
        
        levelGroup.appendChild(levelBtn);
        levelGroup.appendChild(datesContainer);
        sidebar.appendChild(levelGroup);
      }

    } else {
      chatContainer.innerHTML = '<div style="width: 100%; padding: 24px; text-align: center; color: #d48fa0;">讀取失敗，請稍後再試。</div>';
    }
  } catch (err) {
    console.error(err);
    chatContainer.innerHTML = '<div style="width: 100%; padding: 24px; text-align: center; color: #d48fa0;">伺服器連線異常！</div>';
  }
});
// 綁定關閉 Modal 的行為
document.getElementById('closeChatModal').addEventListener('click', () => {
  document.getElementById('chatModal').style.display = 'none';
});
document.getElementById('closePlayerDetailModal').addEventListener('click', () => {
  document.getElementById('playerDetailModal').style.display = 'none';
});

document.getElementById('playerDetailModal').addEventListener('click', event => {
  if (event.target.id === 'playerDetailModal') {
    document.getElementById('playerDetailModal').style.display = 'none';
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    document.getElementById('playerDetailModal').style.display = 'none';
  }
});
document.getElementById('chatModal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('chatModal')) {
    document.getElementById('chatModal').style.display = 'none';
  }
});

// 側欄即時動態 
const sidebarFeedHeader = document.getElementById('sidebarFeedHeader');
const sidebarFeedContent = document.getElementById('sidebarFeedContent');
const sidebarFeedIcon = document.getElementById('sidebarFeedIcon');

// 滑鼠懸停效果
sidebarFeedHeader.addEventListener('mouseover', () => {
  sidebarFeedHeader.style.background = 'rgba(255, 255, 255, 0.6)';
});
sidebarFeedHeader.addEventListener('mouseout', () => {
  sidebarFeedHeader.style.background = 'transparent';
});

// 點擊展開/收合
sidebarFeedHeader.addEventListener('click', () => {
  const isHidden = sidebarFeedContent.style.display === 'none';
  if (isHidden) {
    sidebarFeedContent.style.display = 'flex';
    sidebarFeedIcon.style.transform = 'rotate(180deg)'; 
  } else {
    sidebarFeedContent.style.display = 'none';
    sidebarFeedIcon.style.transform = 'rotate(0deg)'; 
  }
});

// ==================== 備份系統邏輯 ====================
async function loadBackupData() {
  try {
    const res = await fetch("/api/admin/backups", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      els.autoBackupEnable.checked = data.config.auto_enabled;
      els.autoBackupTime.value = data.config.backup_time;
      
      if (data.backups.length === 0) {
        els.backupTable.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--muted);">目前伺服器上沒有任何備份檔</td></tr>`;
      } else {
        els.backupTable.innerHTML = data.backups.map(b => `
          <tr>
            <td style="font-family: monospace;">${b.filename}</td>
            <td>${b.size_mb} MB</td>
            <td>${b.created_at}</td>
            <td style="text-align: center; display: flex; justify-content: center; gap: 8px;">
              <button class="ghost-btn" style="color: #437699; border-color: #437699; padding: 6px 12px; font-size: 0.85rem;" onclick="promptRestore('${b.filename}')">還原</button>
              <button class="ghost-btn" style="color: #d81b60; border-color: #d81b60; padding: 6px 12px; font-size: 0.85rem;" onclick="promptDelete('${b.filename}')">刪除</button>
            </td>
          </tr>
        `).join("");
      }
    }
  } catch (err) {
    console.error("載入備份清單失敗", err);
  }
}

// 儲存自動備份設定
els.btnSaveConfig?.addEventListener("click", async () => {
  if (!confirm("確定要儲存自動備份設定嗎？")) return;
  
  try {
    const res = await fetch("/api/admin/backups/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        password: state.backupPassword, // 使用暫存的密碼
        auto_enabled: els.autoBackupEnable.checked,
        backup_time: els.autoBackupTime.value
      })
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message);
    } else {
      alert("設定失敗: " + data.detail);
    }
  } catch(e) {
    alert("連線異常");
  }
});

// 手動備份
els.btnManualBackup?.addEventListener("click", async () => {
  if (!confirm("確定要建立即時備份嗎？這將會花費一點時間。")) return;
  
  els.btnManualBackup.textContent = "備份中，請稍候...";
  els.btnManualBackup.disabled = true;
  try {
    const res = await fetch("/api/admin/backups/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ password: state.backupPassword }) // 使用暫存的密碼
    });
    const data = await res.json();
    if (res.ok) {
      alert(`備份成功！檔案名稱：${data.file}`);
      loadBackupData();
    } else {
      alert("備份失敗: " + data.detail);
    }
  } catch(e) {
    alert("連線異常");
  } finally {
    els.btnManualBackup.textContent = "🚀 立即執行備份";
    els.btnManualBackup.disabled = false;
  }
});

// 執行還原 (透過 Window 彈窗防呆)
window.promptRestore = async function(filename) {
  const confirmMsg = `⚠️ 嚴重警告 ⚠️\n\n您確定要將資料庫還原為【${filename}】嗎？\n\n此操作「完全不可逆」，現在資料庫內的所有資料將會被徹底覆蓋且無法救援！\n\n請按「確定」執行還原。`;
  
  if (!confirm(confirmMsg)) return; // 改為 confirm，不需再輸入密碼
  
  try {
    const res = await fetch("/api/admin/backups/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ 
        password: state.backupPassword, // 使用暫存的密碼
        filename: filename 
      })
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message + "\n\n建議您重新整理頁面以獲取最新數據。");
      window.location.reload();
    } else {
      alert("還原失敗: " + data.detail);
    }
  } catch(e) {
    alert("連線異常");
  }
};

// 執行刪除備份檔
window.promptDelete = async function(filename) {
  if (!confirm(`確定要刪除備份檔【${filename}】嗎？\n刪除後將無法恢復！`)) return;
  
  try {
    const res = await fetch("/api/admin/backups/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ 
        password: state.backupPassword, // 使用暫存的密碼
        filename: filename 
      })
    });
    const data = await res.json();
    if (res.ok) {
      alert(data.message);
      loadBackupData(); // 刪除成功後自動重新整理清單
    } else {
      alert("刪除失敗: " + data.detail);
    }
  } catch(e) {
    alert("連線異常");
  }
};