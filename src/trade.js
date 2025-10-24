import { state, activeStock, FEE, SLIP } from "./state.js";
import { log, updateHUD } from "./ui.js";

// ±号
const rsign = () => (Math.random() < 0.5 ? -1 : 1);

/**
 * 選択銘柄に対して数量で売買
 * +qty => 買い / -qty => 売り
 * 手数料＆スリッページを反映
 * 「保有中のみ」月進行のため、買い後は monthActive=true / 全売却なら false
 * 取引後は HUD 更新＆ループ再起動キックを送る
 */
export function transact(qty) {
  const s = activeStock();
  if (!s || !Number.isFinite(qty) || qty === 0) return;

  // スリッページは現在の設定を反映（すべらない約定なら 0）
  const slip = 1 + (SLIP() ? rsign() * SLIP() : 0);
  const price = s.price * slip;
  const gross = price * Math.abs(qty);
  const fee = gross * FEE();

  if (qty > 0) {
    // 買い
    const cost = gross + fee;
    if (cost > state.cash) {
      log('<span class="red">現金不足で買えません</span>');
      // ループが止まっていた場合の保険
      window.dispatchEvent(new Event("kickLoop"));
      return;
    }
    state.cash -= cost;
    s.shares += qty;
    log(`買い ${s.id} ${qty}株 @${price.toFixed(2)} 手数料${fee.toFixed(2)}`);
    state.monthActive = true;
  } else {
    // 売り
    const sell = Math.abs(qty);
    if (sell > s.shares) {
      log('<span class="red">保有株が足りません</span>');
      window.dispatchEvent(new Event("kickLoop"));
      return;
    }
    const proceeds = gross - fee;
    state.cash += proceeds;
    s.shares -= sell;
    log(`売り ${s.id} ${sell}株 @${price.toFixed(2)} 手数料${fee.toFixed(2)}`);
    const any = state.stocks.some((st) => st.shares > 0);
    state.monthActive = any;
  }

  updateHUD();

  // ★ ループ再起動キック：何らかの理由で止まっていても復帰させる
  window.dispatchEvent(new Event("kickLoop"));
}
