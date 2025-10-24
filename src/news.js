import { state } from "./state.js";
import { log } from "./ui.js";

/**
 * 今月のマクロニュースをランダム生成
 * - 複数セクターを抽出
 * - 強気/弱気と影響度（drift）を決定
 */
export function genMacroNews() {
  const sectors = [
    "テクノロジー",
    "食品",
    "エネルギー",
    "医薬品",
    "小売",
    "ロボティクス",
  ];
  // 3〜5個くらいのセクターをランダムにピック
  const picks = sectors
    .slice()
    .sort(() => Math.random() - 0.5)
    .slice(0, 3 + Math.floor(Math.random() * 2));

  const bullAngles = [
    "AI投資が再加速",
    "個人消費が堅調",
    "政策支援で追い風",
    "需要回復の兆し",
    "大口の買い観測",
  ];
  const bearAngles = [
    "在庫調整が長期化",
    "価格競争が激化",
    "規制強化の懸念",
    "資源高でコスト増",
    "品質問題のリスク",
  ];

  return picks.map((sec) => {
    const bull = Math.random() < 0.6; // 強気の方がやや多め
    // 影響度（1日あたりのドリフト加算）。弱気の方が控えめ〜中程度に
    const mag = bull
      ? 0.0015 + Math.random() * 0.0025
      : -(0.0012 + Math.random() * 0.002);
    const mood = bull ? "強気" : "弱気";
    const body = `${mood}。「${
      (bull ? bullAngles : bearAngles)[Math.floor(Math.random() * 5)]
    }」という声。`;
    return { sector: sec, mood, drift: mag, body };
  });
}

/**
 * 今月のニュースを state.stocks に適用
 * - 先月分の drift 加算を巻き戻す
 * - 今月分を加算
 */
export function applyMacroNews(news) {
  // 先月の加算分を戻す
  state.prevBoosts.forEach((x) => {
    const st = state.stocks[x.idx];
    st.drift -= x.delta;
  });
  state.prevBoosts = [];

  // 今月分を反映
  state.stocks.forEach((s, idx) => {
    const hit = news.find((n) => n.sector === s.sector);
    const delta = hit ? hit.drift : 0;
    s.drift += delta;
    state.prevBoosts.push({ idx, delta });
  });

  state.macro = news;
  log('<span class="green">📰 今月の新聞を発行しました</span>');
}

/**
 * 新聞ダイアログに中身を描画
 * - セクター別ニュースをカードUIで
 * - 銘柄ガイドは2列カード、クリックで銘柄にジャンプ
 */
export function renderNewspaper() {
  const box = document.getElementById("macroNews");
  const guide = document.getElementById("stockGuide");
  if (!box || !guide || !state.macro) return;

  // セクター名で並べ替え、強弱バッジ付与
  const sorted = state.macro
    .slice()
    .sort((a, b) => a.sector.localeCompare(b.sector, "ja"));

  box.innerHTML =
    `<div class="news-grid">` +
    sorted
      .map((n) => {
        const badgeCls = n.drift > 0 ? "badge good" : "badge bad";
        const driftStr = `${n.drift > 0 ? "+" : ""}${(n.drift * 100).toFixed(
          2
        )}%/日`;
        return `<div class="news-card">
          <div class="row" style="justify-content:space-between">
            <b>${n.sector}</b>
            <span class="badge ${badgeCls}">${n.mood}</span>
          </div>
          <div class="hint" style="margin-top:6px">${n.body}</div>
          <div class="muted" style="margin-top:6px">影響：${driftStr}</div>
        </div>`;
      })
      .join("") +
    `</div>`;

  // 銘柄ガイド：セクター → ティッカー順
  const stocksSorted = state.stocks
    .slice()
    .sort(
      (a, b) =>
        a.sector.localeCompare(b.sector, "ja") || a.id.localeCompare(b.id, "ja")
    );

  guide.innerHTML =
    `<div class="guide-grid">` +
    stocksSorted
      .map(
        (
          s
        ) => `<div class="news-card" style="cursor:pointer" data-i="${state.stocks.indexOf(
          s
        )}">
        <div class="row" style="justify-content:space-between">
          <b>${s.id}</b><span class="badge">${s.sector}</span>
        </div>
        <div class="muted">${s.name}</div>
        <div class="hint" style="margin-top:6px">${s.desc || "-"}</div>
      </div>`
      )
      .join("") +
    `</div>`;

  // クリックで銘柄ジャンプ
  guide.querySelectorAll("[data-i]").forEach((el) => {
    el.addEventListener("click", () => {
      const i = Number(el.getAttribute("data-i"));
      if (!Number.isNaN(i)) state.active = i; // HUD/チャート更新は次フレームで反映
    });
  });
}
