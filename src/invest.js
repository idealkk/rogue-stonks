// src/invest.js
import { state } from "./state.js";
import { log } from "./ui.js";

/**
 * 業界投資システム
 * - セクターごとに投資できる（永続強化）
 * - レベルが上がるほど「そのセクター銘柄の上昇しやすさ（drift）」が少し増える
 * - 投資のたびに次回コストが増える（指数的に上昇）
 *
 * 仕様（デフォルト値）:
 *  baseCost: 初回コスト 120
 *  costMul:  1回ごとのコスト倍率 1.6（例: 120 → 192 → 307 → …）
 *  bonusPerLevel: レベル1ごとに drift に +0.0006（= 0.06%/日）を恒久付与（実計算時に合算）
 *  capLevel: 上限 12（必要なら調整）
 */

const CONFIG = {
  baseCost: 120,
  costMul: 1.6,
  bonusPerLevel: 0.0006,
  capLevel: 12,
};

function ensureMap() {
  if (!state.sectorInvest) state.sectorInvest = {};
  // いま存在するセクターを初期化
  const sectors = new Set(state.stocks.map((s) => s.sector || "その他"));
  sectors.forEach((sec) => {
    if (!state.sectorInvest[sec]) {
      state.sectorInvest[sec] = {
        level: 0,
        nextCost: CONFIG.baseCost,
      };
    }
  });
}

/** 初期化：ゲーム開始/リセット時に呼ぶ */
export function initInvestments() {
  ensureMap();
}

/** 現在のセクターボーナス（drift 加算値）を返す */
export function getSectorBonus(sector) {
  ensureMap();
  const ent = state.sectorInvest[sector];
  if (!ent) return 0;
  return ent.level * CONFIG.bonusPerLevel;
}

/** 次の投資コスト（表示用） */
export function getNextCost(sector) {
  ensureMap();
  const ent = state.sectorInvest[sector];
  return ent ? ent.nextCost : CONFIG.baseCost;
}

/** セクターに投資を行う（成功で true を返す） */
export function investInSector(sector) {
  ensureMap();
  const ent = state.sectorInvest[sector];
  if (!ent) return false;

  if (ent.level >= CONFIG.capLevel) {
    log(
      `<span class="muted">🏗️ ${sector} はこれ以上強化できません（最大レベル）</span>`
    );
    return false;
  }
  const cost = Math.floor(ent.nextCost);
  if (state.cash < cost) {
    log(
      `<span class="red">現金が足りません（必要: ${cost.toLocaleString()}）</span>`
    );
    return false;
  }

  // 支払い＆レベルアップ
  state.cash -= cost;
  ent.level += 1;
  ent.nextCost = Math.ceil(
    CONFIG.baseCost * Math.pow(CONFIG.costMul, ent.level)
  );

  // ログ表示（効果説明）
  const bonusNow = (ent.level * CONFIG.bonusPerLevel * 100).toFixed(2);
  log(
    `<span class="green">✅ ${sector} に投資！</span> ` +
      `レベル ${ent.level}（上昇しやすさ +${bonusNow}%/日 相当） ` +
      `<span class="muted">次の投資コスト：${ent.nextCost.toLocaleString()}</span>`
  );
  return true;
}

/** UI用：一覧取得（セクター/レベル/次コスト/現在の%ボーナス） */
export function listInvestments() {
  ensureMap();
  return Object.keys(state.sectorInvest)
    .sort()
    .map((sec) => {
      const ent = state.sectorInvest[sec];
      return {
        sector: sec,
        level: ent.level,
        nextCost: ent.nextCost,
        bonusPct: +(ent.level * CONFIG.bonusPerLevel * 100).toFixed(2),
      };
    });
}
