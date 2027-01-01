// 「私の観劇を1枚の画像に」の計算（card.html）。観劇手帖の記録は読むだけ。画面にも保存にも触らない
export const TROUPES = { hana: "花組", tsuki: "月組", yuki: "雪組", hoshi: "星組", sora: "宙組", other: "専科・その他" };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export function parseState(text) {
  try { const s = JSON.parse(text || "{}"); return s && typeof s === "object" && !Array.isArray(s) ? s : {}; } catch { return {}; }
}
const entries = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object" && ISO.test(x.date)) : []);

// 自由に書いた文から、座席と金額らしい部分を隠す。すべての書き方は見つけられない
const D = "0-9０-９", KD = "一二三四五六七八九十百";
const HIDE = [
  new RegExp(`[¥￥]\\s*[${D},，.]+`, "g"),
  new RegExp(`[${D}${KD}千万,，.]+\\s*円`, "g"),
  new RegExp(`(?:[${D}${KD}]+\\s*階席?\\s*)?[${D}${KD}]+\\s*列目?(?:\\s*[-ー－の]?\\s*[${D}]+\\s*番?)?`, "g"),
  new RegExp(`[${D}${KD}]+\\s*階席?`, "g"),
  new RegExp(`[${D}]{2,}\\s*番(?![手目])`, "g"),
  /(?:SS|ＳＳ|[SABＳＡＢ])\s*[+＋]?\s*席/g,
  /最前列|最後列/g,
];
export const hideSeatPrice = (t) => HIDE.reduce((s, re) => s.replace(re, "〇〇"), String(t ?? ""));

export const watched = (log) => entries(log).filter((x) => !x.planned).sort((a, b) => a.date.localeCompare(b.date));
const ofYear = (log, y) => watched(log).filter((x) => x.date.startsWith(y + "-"));
export const countOf = (log, y) => ofYear(log, y).length;
export const stillPlanned = (log, today, y) => entries(log).filter((x) => x.planned && x.date < today && x.date.startsWith(y + "-")).length;
// 今年と去年は、記録がなくても選べる
export const allYears = (log, today) => [...new Set([today.slice(0, 4), String(today.slice(0, 4) - 1), ...watched(log).map((x) => x.date.slice(0, 4))])].sort().reverse();
// 1月と2月は、去年のまとめを先に出す
export const defaultYear = (log, today) => (today.slice(5, 7) <= "02" ? String(today.slice(0, 4) - 1) : today.slice(0, 4));

const ranking = (list) => { const m = new Map(); for (const k of list) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
export function yearCard(log, y, input) {
  const v = input || {}, list = ofYear(log, y), typed = Math.floor(Number(v.count)), count = typed >= 1 ? Math.min(typed, 999) : list.length;
  const own = list.length > 0 && count === list.length; // 回数を直したときは、手帖から数えた内訳を出さない
  const tr = own ? ranking(list.map((x) => TROUPES[x.troupe])) : [], ti = own ? ranking(list.map((x) => x.title?.trim())) : [];
  const months = own ? Array.from({ length: 12 }, (_, i) => list.filter((x) => +x.date.slice(5, 7) === i + 1).length) : null;
  const top = (r) => r.filter((x) => x[1] === r[0][1]), typedBest = String(v.best ?? "").trim();
  const raw = typedBest || (ti[0]?.[1] > 1 && top(ti).length === 1 ? ti[0][0] : ""), word = String(v.word ?? "").trim();
  return {
    count, months, troupe: tr.length ? `${top(tr).map((x) => x[0]).join("・")}（${tr[0][1]}回）` : "",
    best: hideSeatPrice(raw), bestLabel: typedBest || !raw ? "心に残った公演" : `いちばん通った公演（${ti[0][1]}回）`,
    word: hideSeatPrice(word), hid: hideSeatPrice(raw) !== raw || hideSeatPrice(word) !== word,
  };
}
// 1回分。座席・金額・メモは最初から渡さない
export function oneCard(v = {}) {
  const t = (k) => String(v[k] ?? "").trim(), h = (k) => hideSeatPrice(t(k));
  return { plan: !!v.plan, date: ISO.test(v.date) ? v.date : "", troupe: TROUPES[v.troupe] || "", title: h("title"), theater: h("theater"), note: h("note"), hid: ["title", "theater", "note"].some((k) => h(k) !== t(k)) };
}
export const choices = (log) => entries(log).sort((a, b) => b.date.localeCompare(a.date)).map((x) => ({ title: x.title || "", date: x.date, troupe: x.troupe || "", theater: x.theater === "その他" ? "" : x.theater || "", plan: !!x.planned, memo: x.memo || "" }));

// 節目のカード。観た記録だけを古い順に数える。予定と、まだ来ていない日は数えない
export const STEPS = [10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900];
const seen = (log, today) => watched(log).filter((x) => x.date <= today);
export function mileInfo(log, today) {
  const count = seen(log, today).length, next = STEPS.find((n) => n > count) || 0;
  return { count, reached: STEPS.filter((n) => n <= count), next, left: next ? next - count : 0, late: entries(log).filter((x) => x.planned && x.date < today).length };
}
// 手で直したときは、そのときの回数も一緒に残す。あとで記録が増えても、別の回のカードに出さないため
export function editMile(log, today, v, key, value) {
  const c = mileCard(log, today, v), out = { ...v };
  if (c.n) out.n = c.n;
  if (c.n && key !== "word") { out.title = out.title ?? c.title; out.date = out.date ?? c.date; } // 公演名と日にちは組で残す
  return { ...out, [key]: value };
}
const hasN = (v) => Number(v.n) >= 1;
// 開いたとき。回数の無い保存は、公演名と日にちが何回目の分か分からないので使わず、ひとことだけ残す
export function openMile(v) {
  const o = v && typeof v === "object" && !Array.isArray(v) ? v : {};
  return hasN(o) ? o : o.word ? { word: o.word } : {};
}
// 回数を変える。公演名と日にちは手帖から入れ直す。keep は、回数より先に公演名を書いた人の文字を残すとき
export const numMile = (v, n, keep) => (keep ? { ...v, n } : { n, word: v.word || "" });
// v.n・v.title・v.date は手で直した分。title と date は、空の文字なら「出さない」、無ければ手帖から入れる
export function mileCard(log, today, v) {
  v = v || {};
  const list = seen(log, today), typed = Math.floor(Number(v.n)), n = typed >= 1 ? Math.min(typed, 999) : STEPS.filter((s) => s <= list.length).at(-1) || 0;
  const at = n ? list[n - 1] : null, raw = String(v.title ?? at?.title ?? "").trim(), day = v.date ?? at?.date ?? "", word = String(v.word ?? "").trim();
  return { n, fromLog: !!at, title: hideSeatPrice(raw), date: ISO.test(day) ? day : "", word: hideSeatPrice(word), hid: hideSeatPrice(raw) !== raw || hideSeatPrice(word) !== word };
}
