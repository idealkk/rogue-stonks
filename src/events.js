import { state } from "./state.js";
import { log } from "./ui.js";

/* =========================================================
   RogueStonks - Events System (複数イベント＋パーク連動)
   - major（大）: ポップアップ表示・効果大・期間長め（最大2件）
   - mini（小）: ログ通知のみ・効果小・期間短め（最大3件）
   - パーク連動:
     - eventRateBoost …… 発生率 +5pt
     - eventAmp ………… 強度倍率（良悪ともに倍率。悪だけ下げたい時は badEventAmp）
     - goodEventBias/badEventBias … 良/悪の出やすさ
     - insiderChance …… 事前に「良/悪」を予兆ポップで知らせる
     - badEventAmp …… 「悪いイベント」のみ強度をさらに掛け算（例 0.5）
   - 後方互換：state.event は “最初の major” を常に指す
   ========================================================= */

/* ---------- イベント定義 ---------- */
export const EVENTS_MAJOR = [
  {
    key: "product_hit",
    headline: "新製品が大ヒット！",
    body: "予約が殺到し、売上上方修正の期待が高まっています。",
    dur: [10, 18],
    gap: [+0.1, +0.2],
    drift: +0.0032,
    vol: +0.01,
  },
  {
    key: "rating_up",
    headline: "主要機関が格上げ",
    body: "投資格付けの引き上げにより、買いが集まっています。",
    dur: [8, 14],
    drift: +0.0022,
    vol: +0.006,
  },
  {
    key: "supply_ok",
    headline: "供給網の復旧",
    body: "部材不足が解消し、生産が回復基調にあります。",
    dur: [8, 12],
    drift: +0.0016,
    vol: -0.004,
  },
  {
    key: "scandal",
    headline: "経営スキャンダル報道",
    body: "経営陣の不正疑惑により、投資家心理が悪化しています。",
    dur: [10, 18],
    gap: [-0.25, -0.15],
    drift: -0.0032,
    vol: +0.016,
  },
  {
    key: "reg_risk",
    headline: "規制強化の観測",
    body: "新たな規制議論で先行きが懸念されています。",
    dur: [8, 14],
    drift: -0.0022,
    vol: +0.008,
  },
  {
    key: "recall",
    headline: "製品リコールの報道",
    body: "品質問題の指摘で、一時的に売りが優勢です。",
    dur: [8, 12],
    drift: -0.0019,
    vol: +0.01,
  },
];

export const EVENTS_MINI = [
  {
    key: "rumor_contract",
    headline: "大型受注の噂",
    body: "真偽不明の情報で買いが先行しています。",
    dur: [4, 7],
    drift: +0.001,
    vol: +0.004,
  },
  {
    key: "minor_bug",
    headline: "軽微な不具合報告",
    body: "軽度なトラブル報告により様子見ムード。",
    dur: [4, 7],
    drift: -0.001,
    vol: +0.004,
  },
  {
    key: "media_pickup",
    headline: "メディア特集",
    body: "メディアで紹介され注目度が上がっています。",
    dur: [3, 6],
    drift: +0.0008,
    vol: +0.003,
  },
  {
    key: "exec_comment",
    headline: "経営陣コメントが波紋",
    body: "曖昧な発言が投資家の不安を呼びました。",
    dur: [3, 6],
    drift: -0.0008,
    vol: +0.003,
  },
];

/* ---------- 抽選率 ---------- */
const _boost = () =>
  Math.min(0.4, state.eventRateBoostPts || (state.eventRateBoost ? 0.05 : 0));
const P_MAJOR = () => 0.12 + _boost();
const P_MINI = () => 0.15 + _boost();

/* ---------- 上限 ---------- */
const MAX_MAJOR = 2;
const MAX_MINI = 3;

/* ---------- 判定関数 ---------- */
function isGood(ev) {
  const g = ev.gap ? Math.max(...ev.gap) : 0;
  return (ev.drift ?? 0) + g > 0;
}
function isBad(ev) {
  const g = ev.gap ? Math.min(...ev.gap) : 0;
  return (ev.drift ?? 0) + g < 0;
}

/* ---------- 良/悪の偏り（パーク反映） ---------- */
function pickEventDefWithBias(list) {
  const goodList = list.filter(isGood);
  const badList = list.filter(isBad);
  const neutral = list.filter((d) => !isGood(d) && !isBad(d));
  const gBias = Math.max(0, Math.min(1, state.goodEventBias || 0));
  const bBias = Math.max(0, Math.min(1, state.badEventBias || 0));
  const r = Math.random();
  if (r < gBias && goodList.length)
    return goodList[Math.floor(Math.random() * goodList.length)];
  if (r < gBias + bBias && badList.length)
    return badList[Math.floor(Math.random() * badList.length)];
  const pool = neutral.length ? neutral : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ---------- 状態準備 ---------- */
function ensureEventArrays() {
  if (!state.events) state.events = [];
  if (!state.eventsMajor) state.eventsMajor = [];
  if (!state.eventsMini) state.eventsMini = [];
  state.event = state.eventsMajor[0] ?? null; // 後方互換
}

/* ---------- 効果適用（悪だけ弱めも反映） ---------- */
function applyEventToStock(def, s, amp = 1) {
  let mul = amp * (isBad(def) && state.badEventAmp ? state.badEventAmp : 1);
  if (def.gap) {
    const g = def.gap[0] + Math.random() * (def.gap[1] - def.gap[0]);
    s.price = Math.max(0.01, s.price * (1 + g * mul));
    s.history.push(s.price);
  }
  s.drift += (def.drift ?? 0) * mul;
  s.vol = Math.max(0.005, s.vol + (def.vol ?? 0) * mul);
}

/* ---------- major ポップアップ ---------- */
function showEventPopup(ev, s) {
  if (state.inMonthSummary) {
    log(
      `<span class="yellow">📰 ${s.id}：${ev.def.headline}</span><br><span class="muted">${ev.def.body}</span>`
    );
    return;
  }
  const dlg = document.getElementById("eventPopup");
  const title = document.getElementById("evTitle");
  const desc = document.getElementById("evDesc");
  const stats = document.getElementById("evStats");
  const btn = document.getElementById("evClose");
  if (!dlg || !title || !desc || !stats || !btn) {
    log(
      `<span class="yellow">📰 ${s.id}：${ev.def.headline}</span><br><span class="muted">${ev.def.body}</span>`
    );
    return;
  }
  const d = ev.def;
  const gapTxt = d.gap
    ? `${(d.gap[0] * 100).toFixed(1)}%～${(d.gap[1] * 100).toFixed(1)}%`
    : "なし";
  title.textContent = `イベント：${d.headline}`;
  desc.textContent = d.body;
  stats.innerHTML = `<div>銘柄</div><div>${s.id}（${s.name}）</div>
    <div>影響期間</div><div>${ev.days}日</div>
    <div>ギャップ</div><div>${gapTxt}</div>
    <div>傾き</div><div>${((d.drift ?? 0) * 100).toFixed(2)}%/日</div>
    <div>ボラ</div><div>${((d.vol ?? 0) * 100).toFixed(2)}%</div>`;
  state.pauseCount++;
  btn.onclick = () => {
    try {
      dlg.close();
    } catch {}
    state.pauseCount = 0;
    window.dispatchEvent(new Event("kickLoop"));
  };
  dlg.showModal();
}

/* ---------- 予兆（インサイダーの噂） ---------- */
function showInsiderHint(kind /* 'good' | 'bad' */) {
  if (!state.insiderChance) return;
  if (Math.random() >= state.insiderChance) return;

  // 月次サマリー中はログだけ
  if (state.inMonthSummary) {
    log(
      `<span class="yellow">👀 予兆：</span><span class="muted">${
        kind === "good" ? "良い" : "悪い"
      }ニュースの気配…</span>`
    );
    return;
  }
  const dlg = document.getElementById("eventPopup");
  const title = document.getElementById("evTitle");
  const desc = document.getElementById("evDesc");
  const stats = document.getElementById("evStats");
  const btn = document.getElementById("evClose");
  if (!dlg || !title || !desc || !stats || !btn) {
    log(
      `<span class="yellow">👀 予兆：</span><span class="muted">${
        kind === "good" ? "良い" : "悪い"
      }ニュースの気配…</span>`
    );
    return;
  }
  title.textContent = "予兆：近くニュースが出そう";
  desc.textContent =
    kind === "good"
      ? "良い方向の話が流れています（どの銘柄かは不明）"
      : "警戒：悪い話が出るかもしれません";
  stats.innerHTML = `<div>種類</div><div>${
    kind === "good" ? "良い系" : "悪い系"
  }</div><div>ヒント</div><div>銘柄は不明（間もなく判明）</div>`;
  state.pauseCount++;
  btn.onclick = () => {
    try {
      dlg.close();
    } catch {}
    state.pauseCount = 0;
    window.dispatchEvent(new Event("kickLoop"));
  };
  dlg.showModal();
}

/* ---------- 銘柄選択（保有バイアス） ---------- */
function pickStockFor(def) {
  const good = isGood(def),
    bad = isBad(def);
  const held = new Set();
  state.stocks.forEach((s, i) => {
    if (s.shares > 0) held.add(i);
  });
  const weights = state.stocks.map((s, i) => {
    let w = 1;
    if (good && state.biasGoodOnHeld && held.has(i)) w += 0.7;
    if (bad && state.biasBadOnOthers && !held.has(i)) w += 0.7;
    return Math.max(0.05, w);
  });
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return 0;
}

/* ---------- イベント抽選 ---------- */
export function maybeEvent() {
  ensureEventArrays();

  // major 抽選
  if (state.eventsMajor.length < MAX_MAJOR && Math.random() < P_MAJOR()) {
    // 良/悪 予兆をここで（銘柄は伏せる）
    const peekDef = pickEventDefWithBias(EVENTS_MAJOR);
    showInsiderHint(isGood(peekDef) ? "good" : "bad");

    // 実際の発生
    const def = peekDef; // 予兆と同じ分布から
    const k = pickStockFor(def),
      s = state.stocks[k];
    const days = Math.round(
      def.dur[0] + Math.random() * (def.dur[1] - def.dur[0])
    );
    const ev = { type: "major", stockIndex: k, def, days, totalDays: days };
    state.events.push(ev);
    state.eventsMajor.push(ev);
    state.event = state.eventsMajor[0] ?? null; // 後方互換
    applyEventToStock(def, s, state.eventAmp || 1);
    log(`<span class="yellow">📰 ${s.id}：${def.headline}</span>`);
    showEventPopup(ev, s);
  }

  // mini 抽選
  if (state.eventsMini.length < MAX_MINI && Math.random() < P_MINI()) {
    const peekDef = pickEventDefWithBias(EVENTS_MINI);
    showInsiderHint(isGood(peekDef) ? "good" : "bad");

    const def = peekDef;
    const k = pickStockFor(def),
      s = state.stocks[k];
    const days = Math.round(
      def.dur[0] + Math.random() * (def.dur[1] - def.dur[0])
    );
    const ev = { type: "mini", stockIndex: k, def, days, totalDays: days };
    state.events.push(ev);
    state.eventsMini.push(ev);
    applyEventToStock(def, s, state.eventAmp || 1);
    log(
      `<span class="yellow">🗞️ ${s.id}：${def.headline}</span><br><span class="muted">${def.body}</span>`
    );
  }
}

/* ---------- 日次進行 ---------- */
export function progressEvent() {
  ensureEventArrays();
  if (state.events.length === 0) return;
  const ended = [];
  state.events.forEach((ev) => {
    ev.days--;
    if (ev.days <= 0) ended.push(ev);
  });
  if (ended.length) {
    ended.forEach((ev) => {
      const arr = ev.type === "major" ? state.eventsMajor : state.eventsMini;
      const i1 = arr.indexOf(ev);
      if (i1 >= 0) arr.splice(i1, 1);
      const i2 = state.events.indexOf(ev);
      if (i2 >= 0) state.events.splice(i2, 1);
      const s = state.stocks[ev.stockIndex];
      log(
        `<span class="muted">📰 ${s.id}：${ev.def.headline} の影響が終了しました。</span>`
      );
    });
    state.event = state.eventsMajor[0] ?? null;
  }
}

/* ---------- アクティブ一覧（任意でUIに使える） ---------- */
export function listActiveEvents() {
  ensureEventArrays();
  return state.events.map((e) => {
    const s = state.stocks[e.stockIndex];
    return {
      ticker: s.id,
      name: s.name,
      type: e.type,
      headline: e.def.headline,
      days: e.days,
    };
  });
}
