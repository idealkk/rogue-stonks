// ===== Imports =====
import {
  state,
  isPaused,
  pause,
  resume,
  totalNetWorth,
  fmt,
  FEE,
  saveBest,
} from "./state.js";
import { updateHUD, drawMain, drawMinis, log, ensureMiniGrid } from "./ui.js";
import { maybeEvent, progressEvent } from "./events.js";
import { genMacroNews, applyMacroNews, renderNewspaper } from "./news.js";
import { openPerkDraft } from "./perks.js";
import { transact } from "./trade.js";
import { getSectorBonus, initInvestments } from "./invest.js";

// ===== Price Step (GBM with sub-steps) =====
function stepPrices(dt) {
  const sqdt = Math.sqrt(dt);
  for (const s of state.stocks) {
    const prev = s.price;

    // Box-Muller
    let u = 0,
      v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    const Z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);

    // ★ Sector bonus added to effective drift
    const mu = s.drift + (getSectorBonus(s.sector || "その他") || 0);
    const sigma = s.vol;

    let next =
      s.price * Math.exp((mu - 0.5 * sigma * sigma) * dt + sigma * Z * sqdt);

    // Optional daily fall limit
    if (state.fallFloor) {
      const drop = next / prev - 1;
      const limit = -state.fallFloor;
      if (drop < limit) next = prev * (1 + limit);
    }

    s.price = Math.max(0.01, next);
    s.history.push(s.price);
    if (s.history.length > 800) s.history.shift();
  }
}

// ===== Newspaper dialog =====
function openNewsDialog() {
  const dlg = document.getElementById("newspaper");
  if (!dlg) return;

  renderNewspaper();

  const btn = document.getElementById("newsClose");
  if (btn) {
    btn.onclick = () => {
      try {
        dlg.close();
      } catch {}
      // after news → perk draft (if any)
      resume();
      const next = state._afterNews;
      state._afterNews = null;
      if (typeof next === "function") setTimeout(next, 0);
      window.dispatchEvent(new Event("kickLoop"));
    };
  }

  pause();
  dlg.showModal();
}

// ===== Month summary (reuse #eventPopup UI) =====
function openMonthSummary() {
  pause();
  state.inMonthSummary = true;

  const dlg = document.getElementById("eventPopup");
  if (!dlg) return;

  const nwNow = totalNetWorth();
  const startN = state.monthStartNW ?? nwNow;
  const profit = nwNow - startN;
  const days = Math.max(1, state.day - (state.monthStartDay ?? state.day));
  const gameMonth = Math.floor((Math.max(1, state.day) - 1) / 30) + 1;

  const title = document.getElementById("evTitle");
  const desc = document.getElementById("evDesc");
  const stats = document.getElementById("evStats");
  const ok = document.getElementById("evClose");

  if (title) title.textContent = `今月の決算（${gameMonth}月）`;
  if (desc)
    desc.textContent =
      "1ヶ月の結果です。OKを押すと「新聞→アイテム選択」に進みます。";
  if (stats)
    stats.innerHTML = `
    <div>期間</div><div>${days} 日</div>
    <div>開始時資産</div><div>${fmt(startN)}</div>
    <div>現在資産</div><div>${fmt(nwNow)}</div>
    <div>損益</div><div>${profit >= 0 ? '<span class="green">+' : ""}${fmt(
      profit
    )}${profit >= 0 ? "</span>" : ""}</div>
  `;

  if (ok) {
    ok.onclick = () => {
      try {
        dlg.close();
      } catch {}
      state.pauseCount = 0;
      resume();

      // after news, open perk draft
      state._afterNews = () => openPerkDraft();

      startNewMonth(false);
      state.inMonthSummary = false;
      window.dispatchEvent(new Event("kickLoop"));
    };
  }

  dlg.showModal();
}

// ===== Start of month processing =====
function startNewMonth(initial = false) {
  // Monthly cash bonus (dividend_magic)
  if (!initial && (state.dividendBoost || 0) > 0) {
    const add = state.cash * state.dividendBoost;
    state.cash += add;
    log(
      `<span class="green">💸 月末ボーナス：現金 +${(
        state.dividendBoost * 100
      ).toFixed(1)}% → +${fmt(add)}</span>`
    );
  }

  // Optional: net-worth based dividend
  if (!initial && state.dividendRate > 0) {
    const nw = totalNetWorth();
    const add = nw * state.dividendRate;
    state.cash += add;
    log(
      `<span class="green">💸 配当：+${fmt(add)}（${(
        state.dividendRate * 100
      ).toFixed(1)}%）</span>`
    );
  }

  // Macro news (also sets per-30d guidance text)
  const news = genMacroNews();
  applyMacroNews(news);

  // Reset month counters
  state.monthLeft = state.monthLen;
  state.monthStartNW = totalNetWorth();
  state.monthStartDay = state.day;

  // Pause & show newspaper (resume inside close handler)
  openNewsDialog();
}

// ===== Populate stock selector =====
function populateStockSelect() {
  const sel = document.getElementById("stockSelect");
  if (!sel) return;
  sel.innerHTML = "";
  state.stocks.forEach((s, i) => {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `${s.id} — ${s.name}（${s.sector ?? "-"}）`;
    sel.appendChild(opt);
  });
  sel.value = String(state.active);
}

// ===== Wire buttons & shortcuts =====
function wire() {
  const sp = document.getElementById("speed");
  if (sp)
    sp.addEventListener("change", (e) => {
      state.tickMs = Number(e.target.value);
      state.frameMs = Math.max(16, Math.floor(state.tickMs / state.subSteps));
      updateHUD();
    });

  const sel = document.getElementById("stockSelect");
  if (sel)
    sel.addEventListener("change", (e) => {
      state.active = Number(e.target.value);
      updateHUD();
    });

  const buyBtn = document.getElementById("buy");
  const sellBtn = document.getElementById("sell");
  if (buyBtn)
    buyBtn.addEventListener("click", () => {
      const q = Math.max(
        1,
        Math.floor(Number(document.getElementById("qty")?.value || 1))
      );
      transact(q);
    });
  if (sellBtn)
    sellBtn.addEventListener("click", () => {
      const q = Math.max(
        1,
        Math.floor(Number(document.getElementById("qty")?.value || 1))
      );
      transact(-q);
    });

  const allin = document.getElementById("allin");
  if (allin)
    allin.addEventListener("click", () => {
      const s = state.stocks[state.active];
      const max = Math.floor((state.cash * (1 - FEE())) / s.price);
      if (max > 0) transact(max);
      else log('<span class="red">ALL-INできない</span>');
    });

  const panic = document.getElementById("panic");
  if (panic)
    panic.addEventListener("click", () => {
      const s = state.stocks[state.active];
      if (s.shares > 0) transact(-s.shares);
      else log("売る株がない");
    });

  const newsBtn = document.getElementById("newsBtn");
  if (newsBtn) newsBtn.addEventListener("click", () => openNewsDialog());

  const reset = document.getElementById("reset");
  if (reset) reset.addEventListener("click", () => resetGame());

  // Enter = Buy / Shift+Enter = Sell
  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = Math.max(
        1,
        Math.floor(Number(document.getElementById("qty")?.value || 1))
      );
      if (e.shiftKey) transact(-q);
      else transact(q);
    }
  });

  // Kick loop when unpaused from dialogs
  window.addEventListener("kickLoop", () => {
    const interval =
      state.frameMs || Math.max(16, Math.floor(state.tickMs / state.subSteps));
    if (state.running && !state.timer) {
      state.timer = setTimeout(subTick, interval);
    }
  });
}

// ===== Sub tick (sub-steps drive) =====
function subTick() {
  if (!state.running) return;

  const interval =
    state.frameMs || Math.max(16, Math.floor(state.tickMs / state.subSteps));

  if (isPaused()) {
    state.timer = setTimeout(subTick, interval);
    return;
  }

  state.tickStart = performance.now();
  stepPrices(1 / state.subSteps);

  // Charts
  const canvas = document.getElementById("chart");
  if (canvas) drawMain(canvas);
  ensureMiniGrid();
  drawMinis();

  // sub-step rolling
  state.subi++;
  if (state.subi >= state.subSteps) {
    state.subi = 0;

    // daily tick
    state.day++;
    state.monthActive = true;
    state.monthLeft--;

    // End of month → summary → newspaper → perk
    if (state.monthLeft <= 0 && !state.inMonthSummary) {
      openMonthSummary();
      state.timer = setTimeout(subTick, interval);
    } else {
      // Every 3 days: perk draft (pause inside dialog)
      if (state.day % 3 === 0) {
        setTimeout(() => openPerkDraft(), 0);
      }
      // Events
      progressEvent();
      maybeEvent();
      state.timer = setTimeout(subTick, interval);
    }
  } else {
    state.timer = setTimeout(subTick, interval);
  }

  updateHUD();

  // Game over guard
  if (totalNetWorth() <= 0) {
    state.running = false;
    log('<span class="red">GAME OVER：資産が尽きました</span>');
    saveBest();
  }
}

// ===== Reset game =====
export function resetGame() {
  clearTimeout(state.timer);

  Object.assign(state, {
    running: true,
    day: 0,
    cash: 1000,

    monthLeft: state.monthLen,
    monthActive: true,

    pauseCount: 0,
    event: null,
    buffs: [],

    feeMult: 1.0,
    slipMult: 1.0,
    slipDisabled: false,

    // legacy boost flag（後方互換）
    eventRateBoost: false,

    dividendRate: 0,
    dividendBoost: state.dividendBoost || 0,

    eventAmp: 1.0,
    biasGoodOnHeld: false,
    biasBadOnOthers: false,

    fallFloor: null,
    prevBoosts: [],

    subi: 0,
    inMonthSummary: false,
    _afterNews: null,
  });

  // Reset stocks
  state.stocks.forEach((s) => {
    s.price = s.base ?? s.price;
    s.history = [s.price];
    s.shares = 0;
    s.drift = s.initDrift ?? s.drift;
    s.vol = s.initVol ?? s.vol;
  });

  // Investments init
  initInvestments();

  populateStockSelect();
  updateHUD();
  startNewMonth(true);
  subTick();
}

// ===== Init =====
(function init() {
  // Compute frame interval (used by UI interpolation)
  state.frameMs = Math.max(16, Math.floor(state.tickMs / state.subSteps));

  saveBest();
  wire();
  populateStockSelect();

  // Investments init on boot as well
  initInvestments();

  updateHUD();
  startNewMonth(true);
  subTick();
})();
