import { state, activeStock, totalNetWorth, fmt, SLIP, FEE } from "./state.js";
import { listInvestments, investInSector } from "./invest.js";

/* ---------- 小ユーティリティ ---------- */
function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
function setHTML(id, value) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = value;
}

/* ---------- ログ ---------- */
export function log(msg) {
  const el = document.getElementById("log");
  if (!el) return;
  el.insertAdjacentHTML("afterbegin", `<div>${msg}</div>`);
  const MAX = 200;
  while (el.children.length > MAX) el.removeChild(el.lastChild);
}

/* ---------- ポートフォリオ ---------- */
export function renderPF() {
  const el = document.getElementById("pf");
  if (!el) return;
  el.innerHTML = "";
  state.stocks.forEach((s, i) => {
    const val = s.price * s.shares;
    const active = i === state.active ? "active" : "";
    el.insertAdjacentHTML(
      "beforeend",
      `<div class="row ${active}" style="justify-content:space-between;border-bottom:1px dashed #2b3156;padding:6px 0;cursor:pointer" data-i="${i}">
        <div class="row" style="gap:8px">
          <span class="ticker-pill">${s.id}</span>
          <span class="badge" style="opacity:.9">${s.sector ?? "-"}</span>
          <span class="muted">${s.name}</span>
        </div>
        <div class="row" style="gap:10px">
          <span class="muted">株価</span><b>${fmt(s.price)}</b>
          <span class="muted">保有</span><b>${s.shares}</b>
          <span class="muted">評価</span><b>${fmt(val)}</b>
        </div>
      </div>`
    );
  });

  // クリックで銘柄切替
  el.querySelectorAll("[data-i]").forEach((row) => {
    row.addEventListener("click", () => {
      state.active = Number(row.getAttribute("data-i"));
      const sel = document.getElementById("stockSelect");
      if (sel) sel.value = String(state.active);
      updateHUD();
      const canvas = document.getElementById("chart");
      if (canvas) drawMain(canvas);
    });
  });
}

/* ---------- 能力の表示 ---------- */
export function renderBuffs() {
  const el = document.getElementById("buffs");
  if (!el) return;
  if (state.buffs.length === 0) {
    el.textContent = "—";
    return;
  }
  el.innerHTML = "";
  state.buffs.forEach((b) => {
    const x = b.stacks > 1 ? ` <span class="badge">x${b.stacks}</span>` : "";
    el.insertAdjacentHTML(
      "beforeend",
      `• ${b.name}${x}<br><span class="muted">${b.desc}</span><br>`
    );
  });

  const feePct = (FEE() * 100).toFixed(2) + "%";
  const slipPct = state.slipDisabled
    ? "0.00%"
    : (SLIP() * 100).toFixed(2) + "%";
  el.insertAdjacentHTML(
    "beforeend",
    `<div style="margin-top:6px">
       <span class="badge">いまの手数料: ${feePct}</span>
       <span class="badge">いまのスリッページ: ${slipPct}</span>
     </div>`
  );
}

/* ---------- 業界投資パネル ---------- */
function renderInvestPanel() {
  const wrap = document.getElementById("investPanel");
  if (!wrap) return;
  const items = listInvestments(); // [{sector, level, nextCost, bonusPct}]
  if (!items || items.length === 0) {
    wrap.innerHTML = `<div class="muted">投資できる業界はありません</div>`;
    return;
  }

  wrap.innerHTML = "";
  items.forEach((it) => {
    const can = state.cash >= it.nextCost;
    const row = document.createElement("div");
    row.className = "row";
    row.style.cssText =
      "justify-content:space-between;border-bottom:1px dashed #2b3156;padding:6px 0;gap:8px;flex-wrap:wrap;";
    row.innerHTML = `
      <div class="row" style="gap:8px">
        <span class="badge">${it.sector}</span>
        <span class="muted">Lv</span><b>${it.level}</b>
        <span class="muted">業界ブースト</span><b>+${it.bonusPct.toFixed(
          2
        )}%/日</b>
      </div>
      <div class="row" style="gap:8px">
        <span class="muted">次コスト</span><b>${it.nextCost.toLocaleString()}</b>
        <button class="primary" data-sec="${it.sector}" ${
      can ? "" : "disabled"
    }>投資する</button>
      </div>
    `;
    wrap.appendChild(row);
  });

  wrap.querySelectorAll("button[data-sec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sec = btn.getAttribute("data-sec");
      const ok = investInSector(sec);
      if (ok) updateHUD();
    });
  });
}

/* ---------- ヘッダ/HUD ---------- */
export function updateHUD() {
  const st = activeStock();
  setText("ticker", st?.id ?? "-");
  setText("price", st ? fmt(st.price) : "-");
  setText("shares", st ? String(st.shares) : "0");
  setText("cash", fmt(state.cash));

  const nw = totalNetWorth();
  setHTML(
    "net",
    `${fmt(nw)} ` +
      (nw >= 1000
        ? '<span class="green">▲</span>'
        : '<span class="red">▼</span>')
  );

  // 日付
  const gameMonth = Math.floor((Math.max(1, state.day) - 1) / 30) + 1;
  const dayInMonth = ((Math.max(1, state.day) - 1) % 30) + 1;
  setText("period", `${gameMonth}月${dayInMonth}日 / 残り${state.monthLeft}日`);

  // 速度ピル
  setText("speedPill", `Tick = ${state.tickMs}ms / 1日`);

  // 右ペイン
  renderPF();
  renderBuffs();
  renderInvestPanel(); // ★ 投資パネル更新

  // === イベント発生率の表示 ===
  const boost = Math.min(
    0.4,
    state.eventRateBoostPts ?? (state.eventRateBoost ? 0.05 : 0)
  );
  const majorPct = Math.round((0.12 + boost) * 100);
  const miniPct = Math.round((0.15 + boost) * 100);
  const evTxt = `major ${majorPct}% / mini ${miniPct}%`;
  const elEv =
    document.getElementById("evPct") || document.getElementById("eventRate");
  if (elEv) elEv.textContent = evTxt;

  // ベストスコア
  const bestEl = document.getElementById("best");
  if (bestEl) {
    const best = Number(localStorage.getItem("rogue_stonks_best") || 0);
    bestEl.textContent = fmt(best);
  }
}

/* ---------- メインチャート ---------- */
export function drawMain(canvas) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // グリッド
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = "#2a2f49";
  for (let i = 0; i < 10; i++) {
    const y = ((h - 20) * i) / 9 + 10;
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(w - 10, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const st = activeStock();
  const data = st.history.slice(-200);
  if (data.length < 2) return;

  const min = Math.min(...data),
    max = Math.max(...data);
  const xstep = (w - 20) / (data.length - 1);
  const denom =
    state.frameMs || Math.max(16, Math.floor(state.tickMs / state.subSteps));
  const t = Math.max(
    0,
    Math.min(1, (performance.now() - (state.tickStart || 0)) / denom)
  );

  ctx.beginPath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#7cc55a";
  const last = data.length - 1;
  data.forEach((p, i) => {
    let py = p;
    if (i === last && last > 0) {
      const prev = data[last - 1];
      py = prev + (p - prev) * t;
    }
    const x = 10 + i * xstep;
    const y = 10 + ((max - py) / (max - min + 1e-6)) * (h - 20);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

/* ---------- ミニチャート ---------- */
export function ensureMiniGrid() {
  const grid = document.getElementById("miniGrid");
  if (!grid) return;
  if (grid.childElementCount === state.stocks.length) return;
  grid.innerHTML = "";
  state.stocks.forEach((s, i) => {
    const div = document.createElement("div");
    div.className = "mini";
    div.innerHTML = `<h4><span>${s.id}</span><span class="muted">${s.name}</span></h4><canvas width="260" height="80"></canvas>`;
    div.onclick = () => {
      state.active = i;
      const sel = document.getElementById("stockSelect");
      if (sel) sel.value = String(i);
      updateHUD();
    };
    grid.appendChild(div);
  });
}

export function drawMinis() {
  const grid = document.getElementById("miniGrid");
  if (!grid) return;
  const cvsList = Array.from(grid.querySelectorAll("canvas"));
  const denom =
    state.frameMs || Math.max(16, Math.floor(state.tickMs / state.subSteps));
  cvsList.forEach((cv, idx) => {
    const c = cv.getContext("2d");
    const w = cv.width,
      h = cv.height;
    c.clearRect(0, 0, w, h);
    const data = state.stocks[idx].history.slice(-120);
    if (data.length < 2) return;
    const min = Math.min(...data),
      max = Math.max(...data);
    const xstep = (w - 8) / (data.length - 1);

    c.globalAlpha = 0.15;
    c.strokeStyle = "#445";
    for (let i = 0; i < 4; i++) {
      const y = ((h - 6) * i) / 3 + 3;
      c.beginPath();
      c.moveTo(4, y);
      c.lineTo(w - 4, y);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.beginPath();
    c.lineWidth = 1.5;
    c.strokeStyle = idx === state.active ? "#7cc5ff" : "#99b9ff";
    const t = Math.max(
      0,
      Math.min(1, (performance.now() - (state.tickStart || 0)) / denom)
    );
    const last = data.length - 1;
    data.forEach((p, i) => {
      let py = p;
      if (i === last && last > 0) {
        const prev = data[last - 1];
        py = prev + (p - prev) * t;
      }
      const x = 4 + i * xstep;
      const y = 3 + ((max - py) / (max - min + 1e-6)) * (h - 6);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.stroke();
  });
}

/* ---------- 60fps 補間 ---------- */
(function raf() {
  const canvas = document.getElementById("chart");
  if (canvas) {
    drawMain(canvas);
    drawMinis();
  }
  requestAnimationFrame(raf);
})();
