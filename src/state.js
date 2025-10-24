// ======== ゲーム全体の状態管理 ========

export const BASE_FEE = 0.002; // 手数料 0.2%
export const BASE_SLIP = 0.001; // スリッページ ±0.1%

export const state = {
  running: true,
  day: 0,
  cash: 1000,

  // 月サイクル（ゲーム内で30日＝1ヶ月）
  monthLen: 30,
  monthLeft: 30,
  monthActive: false,
  monthStartNW: 1000,
  monthStartDay: 0,

  // ポーズ制御
  pauseCount: 0,

  // 時間制御（1日 ≒ 16秒）
  tickStart: performance.now(),
  tickMs: 16000, // 1日あたりの実時間
  subSteps: 16, // 1日を16分割（= 1秒ごとに価格更新）
  subi: 0, // いま何分割目か（0..subSteps-1）
  frameMs: 1000, // サブステップ間の時間（tickMs/subSteps）

  // 能力関連
  buffs: [],
  feeMult: 1.0,
  slipMult: 1.0,
  slipDisabled: false,
  eventRateBoost: false,
  dividendRate: 0,
  eventAmp: 1.0,
  biasGoodOnHeld: false,
  biasBadOnOthers: false,
  fallFloor: null,
  prevBoosts: [],

  // イベント・ニュース関連
  event: null,
  macro: null,

  // 銘柄データ
  stocks: [
    {
      id: "NEKO",
      name: "Neko Tech",
      price: 100,
      drift: 0.0005,
      vol: 0.02,
      history: [100],
      shares: 0,
      sector: "テクノロジー",
      desc: "AI・クラウドを中心に急成長するIT企業。",
    },
    {
      id: "TAKO",
      name: "Tako Foods",
      price: 60,
      drift: 0.0002,
      vol: 0.015,
      history: [60],
      shares: 0,
      sector: "食品",
      desc: "冷凍食品と外食チェーン向けの大手食品メーカー。",
    },
    {
      id: "INU",
      name: "Inu Energy",
      price: 140,
      drift: -0.0001,
      vol: 0.03,
      history: [140],
      shares: 0,
      sector: "エネルギー",
      desc: "再エネ事業とガス供給を行う総合エネルギー企業。",
    },
    {
      id: "UMA",
      name: "Uma Pharma",
      price: 80,
      drift: 0.0003,
      vol: 0.018,
      history: [80],
      shares: 0,
      sector: "医薬品",
      desc: "新薬開発を進める中堅製薬会社。",
    },
    {
      id: "KITSU",
      name: "Kitsu Retail",
      price: 50,
      drift: 0.0001,
      vol: 0.022,
      history: [50],
      shares: 0,
      sector: "小売",
      desc: "オンラインと実店舗を併せ持つ人気小売チェーン。",
    },
    {
      id: "KUMA",
      name: "Kuma Robotics",
      price: 180,
      drift: 0.0004,
      vol: 0.028,
      history: [180],
      shares: 0,
      sector: "ロボティクス",
      desc: "産業用ロボットを世界展開するメーカー。",
    },
  ],

  active: 0,
  timer: null,
};

export const isPaused = () => state.pauseCount > 0;
export const pause = () => {
  state.pauseCount++;
};
export const resume = () => {
  state.pauseCount = Math.max(0, state.pauseCount - 1);
};

// 現在の手数料とスリッページ
export const FEE = () => BASE_FEE * state.feeMult;
export const SLIP = () => (state.slipDisabled ? 0 : BASE_SLIP * state.slipMult);

// 現在選択中の銘柄
export const activeStock = () => state.stocks[state.active];

// 総資産計算
export const totalNetWorth = () =>
  state.cash + state.stocks.reduce((s, st) => s + st.shares * st.price, 0);

// 表示フォーマット
export const fmt = (n) =>
  n.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// ±1ランダム符号
export const rsign = () => (Math.random() < 0.5 ? -1 : 1);

// 標準正規乱数（Box-Muller法）
export function gauss() {
  let u = 0,
    v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ベストスコア保存
export function saveBest() {
  const best = Number(localStorage.getItem("rogue_stonks_best") || 0);
  const nw = totalNetWorth();
  if (nw > best)
    localStorage.setItem("rogue_stonks_best", String(Math.floor(nw)));
  const el = document.getElementById("best");
  if (el)
    el.textContent = fmt(
      Number(localStorage.getItem("rogue_stonks_best") || 0)
    );
}
