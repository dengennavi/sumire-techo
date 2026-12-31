// 「グッズの買い物メモ」の計算（kaimono.html）。画面にも保存にも触らない
// 送料と手数料の出典：キャトルレーヴオンラインのご利用ガイド（2027-01-01確認）。直すときは kaimono.html の文も直す
export const SHIP = { checked: "2027-01-01", free: 6000, takkyubin: 770, nekopos: 360 };
export const LIMIT = 300000; // 1回の注文は、どの払い方でも30万円未満
export const COD = [[10000, 275], [30000, 365], [100000, 550], [300000, 915]]; // [未満, 手数料]

export const yen = (n) => Number.isFinite(Number(n)) && Number(n) > 0 ? Math.floor(Number(n)) : 0;
export const lineTotal = (x) => yen(x.price) * Math.max(1, yen(x.qty));
export const sum = (list) => list.reduce((a, x) => a + lineTotal(x), 0);

export function shipping(total, method = "takkyubin", cod = false) {
  total = yen(total);
  const free = total >= SHIP.free;
  const ship = !total || free ? 0 : SHIP[method];
  const codFee = cod && total ? (COD.find(([lt]) => total < lt)?.[1] ?? null) : 0;
  const gap = total && !free ? SHIP.free - total : 0;
  // あと少し足したほうが支払いが増えないのは、足りない額が送料以下のときだけ
  return { total, free, ship, codFee, gap, over: total >= LIMIT, pay: total >= LIMIT ? null : total + ship + codFee, worthAdding: gap > 0 && gap <= ship };
}

export function budget(limit, items, month) {
  const bought = sum(items.filter((x) => x.state === "have" && (x.date ?? "").slice(0, 7) === month));
  const plan = sum(items.filter((x) => x.state === "plan"));
  return { limit: yen(limit), bought, plan, left: yen(limit) - bought - plan };
}

// 全角半角・大文字小文字・ひらがなカタカナ・記号と空白の違いをなくす
export const norm = (s) => String(s ?? "").normalize("NFKC").toLowerCase()
  .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)).replace(/[^\p{L}\p{N}ー]/gu, "");
const pairs = (s) => { const r = []; for (let i = 0; i < s.length - 1; i++) r.push(s.slice(i, i + 2)); return r; };
export function similarity(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return 0.9;
  const x = pairs(a), y = pairs(b), n = x.length + y.length;
  if (!n) return 0;
  let hit = 0;
  for (const p of x) { const i = y.indexOf(p); if (i >= 0) { hit++; y.splice(i, 1); } }
  return (2 * hit) / n;
}
export const findSame = (name, items) => items.map((item) => ({ item, score: similarity(name, item.name) }))
  .filter((r) => r.score >= 0.6).sort((a, b) => b.score - a.score);

export const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map((c) => /[",\r\n]/.test(String(c ?? "")) ? `"${String(c).replace(/"/g, '""')}"` : String(c ?? "")).join(",")).join("\r\n") + "\r\n";
