import { state, fmt } from "./state.js";
import { log, renderBuffs } from "./ui.js";

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const nowTs = () => Date.now();

/* 既存＋修正版：市場の目はスタック可(+5pt/回)＆ドラフトは必ずポーズ */
const PERKS = [
  {
    id: "market_eye",
    name: "市場の目",
    explain: "イベント発生率が上がる（+5pt / 回）",
    apply: () => {
      state.eventRateBoostPts = (state.eventRateBoostPts || 0) + 0.05; // 0.05 = 5pt
    },
    stackable: true,
  },
  {
    id: "lucky_good",
    name: "いいニュースが当たりやすい",
    explain: "良いイベントが出やすくなる（+10%pt/回）",
    apply: () => {
      state.goodEventBias = clamp((state.goodEventBias || 0) + 0.1, 0, 0.6);
    },
    stackable: true,
  },
  {
    id: "impact_up",
    name: "イベントの効き目アップ",
    explain: "イベントの影響が強くなる（×1.10/回）",
    apply: () => {
      state.eventAmp = clamp((state.eventAmp || 1) * 1.1, 1, 2);
    },
    stackable: true,
  },
  {
    id: "fee_half",
    name: "手数料が半分",
    explain: "売買コストが半額になる（重ねがけ可）",
    apply: () => {
      state.feeMult = (state.feeMult ?? 1) * 0.5;
      state.feeMult = clamp(state.feeMult, 0.0625, 1);
    },
    stackable: true,
  },
  {
    id: "slip_zero",
    name: "ズレなし約定",
    explain: "スリッページ（約定ズレ）が常に0になる",
    apply: () => {
      state.slipDisabled = true;
    },
  },
  {
    id: "calm_vol",
    name: "値動きが落ち着く",
    explain: "全銘柄のブレ幅を抑える（安全寄り）",
    apply: () => {
      state.stocks.forEach((s) => (s.vol = Math.max(0.01, s.vol - 0.003)));
    },
    stackable: true,
  },
  {
    id: "held_bias",
    name: "持ってる株に朗報が来やすい",
    explain: "良いイベントは保有銘柄に寄りやすくなる",
    apply: () => {
      state.biasGoodOnHeld = true;
    },
  },
  {
    id: "bad_others",
    name: "他銘柄の悪材料が出やすい",
    explain: "悪いイベントは非保有銘柄に寄りやすくなる",
    apply: () => {
      state.biasBadOnOthers = true;
    },
  },
  {
    id: "cash_plus",
    name: "現金ボーナス +5%",
    explain: "いまの所持金が5%増える（今回だけ）",
    apply: () => {
      state.cash *= 1.05;
      log(`<span class='green'>💰 現金 +5%：${fmt(state.cash)}</span>`);
    },
    instant: true,
  },
];

function updateBuffDescriptions() {
  state.buffs.forEach((b) => {
    switch (b.id) {
      case "market_eye":
        b.desc = `イベント発生率 +${Math.round(
          (state.eventRateBoostPts || 0) * 100
        )}pt`;
        break;
      case "lucky_good":
        b.desc = `良いイベント優先: ${Math.round(
          (state.goodEventBias || 0) * 100
        )}%`;
        break;
      case "impact_up":
        b.desc = `イベント強度: ×${(state.eventAmp || 1).toFixed(2)}`;
        break;
      case "fee_half":
        b.desc = `手数料倍率: ×${(state.feeMult ?? 1).toFixed(3)}`;
        break;
      case "slip_zero":
        b.desc = `スリッページ: 0%`;
        break;
      case "calm_vol":
        b.desc = `全体のブレ幅を抑制`;
        break;
      case "held_bias":
        b.desc = `保有に朗報が来やすい`;
        break;
      case "bad_others":
        b.desc = `非保有に悪材料が来やすい`;
        break;
    }
  });
}

export function grantPerk(def) {
  def.apply();
  if (!def.instant) {
    const hit = state.buffs.find((x) => x.id === def.id);
    if (hit) {
      hit.stacks = (hit.stacks || 1) + 1;
      hit.ts = nowTs();
    } else {
      if (state.buffs.length >= 7) state.buffs.shift();
      state.buffs.push({
        id: def.id,
        name: def.name,
        desc: def.explain,
        stacks: 1,
        ts: nowTs(),
      });
    }
  }
  updateBuffDescriptions();
  renderBuffs();
}

/* ★ここを修正：ダイアログ中は必ず一時停止 */
export function openPerkDraft() {
  const dlg = document.getElementById("perkDraft");
  const box = document.getElementById("perkOptions");
  const skip = document.getElementById("skipPerk");
  if (!dlg || !box || !skip) return;

  // 一時停止
  state.pauseCount++;

  const picks = PERKS.slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);
  box.innerHTML = "";
  picks.forEach((p) => {
    const btn = document.createElement("button");
    btn.className = "primary";
    btn.style.minWidth = "220px";
    btn.innerHTML = `<b>${p.name}</b><br><span class="muted">${p.explain}</span>`;
    btn.onclick = () => {
      grantPerk(p);
      try {
        dlg.close();
      } catch {}
      // 完全復帰
      state.pauseCount = 0;
      window.dispatchEvent(new Event("kickLoop"));
    };
    box.appendChild(btn);
  });

  skip.onclick = () => {
    try {
      dlg.close();
    } catch {}
    log("今回はスキップしました");
    state.pauseCount = 0;
    window.dispatchEvent(new Event("kickLoop"));
  };

  dlg.showModal();
}
