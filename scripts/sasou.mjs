// 「宝塚に誘うカード」の計算と絵（画面は sasou.html）
import { openShows, isEvent, saleOf, jstDay } from "./next-chance.mjs";
export const OFFICIAL = "https://kageki.hankyu.co.jp/";
export const DEFAULT_WORDS = "宝塚、いっしょに観に行きませんか？";
const WD = "日月火水木金土";
export const jd = (s) => { const x = new Date(s.slice(0, 10) + "T00:00:00Z"); return `${x.getUTCMonth() + 1}月${x.getUTCDate()}日（${WD[x.getUTCDay()]}）`; };
const jdy = (s) => `${s.slice(0, 4)}年${jd(s)}`;

// 誘う候補：5組の舞台公演で、まだ終わっていないもの
export const stageShows = (shows, now) => openShows(shows, now).filter((s) => /^[花月雪星宙]組$/.test(s.troupe) && s.show && s.venue && !isEvent(s));
export const period = (s, y) => (s.run.start === s.run.end ? (y ? jdy : jd)(s.run.start) : `${(y ? jdy : jd)(s.run.start)}〜${(y && s.run.start.slice(0, 4) !== s.run.end.slice(0, 4) ? jdy : jd)(s.run.end)}`);
export function ticket(s, now) {
  if (s.extra?.webSoldOut) return "公式のWebチケットは、予定枚数終了のお知らせが出ています。";
  const sale = saleOf(s);
  if (sale && sale.at.slice(0, 10) > jstDay(now)) return `一般前売は${jd(sale.at)}からの予定です。`;
  return "残りがあるかは、公式サイトで確認してください。";
}
// 上演時間は、公式のよくある質問に書かれている劇場だけ
const LENGTH = { "宝塚大劇場": "約3時間", "東京宝塚劇場": "約3時間", "宝塚バウホール": "約2時間半" };
export function inviteText(s, now, words = "", date = "") {
  const len = LENGTH[s.venue];
  return [words.trim() || DEFAULT_WORDS, "", `${s.troupe} ${s.show}`, `場所：${s.venue}`, `期間：${period(s, true)}`, date && `行きたい日：${jd(date)}`, len && `時間：休憩を入れて${len}（公演で変わります）`,
    "服装：決まりはありません。ふだんのお出かけ着で大丈夫です。", `チケット：${ticket(s, now)}`, `公式サイト：${OFFICIAL}`].filter((x, i) => i === 1 || x).join("\n");
}
// 休演日はデータにないので判定しない
export function dateProblem(s, date, now) {
  if (!date) return "";
  if (date < s.run.start || date > s.run.end) return "その日は公演期間の外です。カードには入れていません。";
  return date < jstDay(now) ? "その日はもう過ぎています。カードには入れていません。" : "";
}

// ---- 絵の文字組み ----
// 『題名』と副題（－…－）に分ける
export function titles(show) {
  const out = [], head = show.split("『")[0].trim();
  for (const [, inner, after] of show.matchAll(/『([^』]*)』([^『]*)/g)) {
    const m = inner.match(/^(.+?)\s*([－―−–～〜].+)$/);
    out.push({ main: (m ? m[1] : inner).trim(), sub: ((m ? m[2] : "") + " " + after).trim() });
  }
  if (!out.length) return [{ main: show.trim(), sub: "" }];
  if (head) out[0].sub = [head, out[0].sub].filter(Boolean).join(" ");
  return out;
}
const NOSTART = /^[、。，．）』」！？!?ー－～〜…・ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/;
const chars = (t) => (Intl.Segmenter ? [...new Intl.Segmenter("ja").segment(t)].map((x) => x.segment) : [...t]);
// 英単語の途中では切らない。1語が幅より長いときだけ文字で切る
export function wrap(text, width, measure) {
  const parts = (text.match(/[A-Za-z0-9À-ɏ'’.,!?&-]+|[^A-Za-z0-9À-ɏ'’.,!?&-]+/g) ?? []).flatMap((t) => (/^[A-Za-z0-9À-ɏ'’.,!?&-]/.test(t) && measure(t) <= width ? [t] : chars(t)));
  const lines = []; let line = "";
  for (const p of parts) {
    if (line && measure((line + p).trimEnd()) > width) {
      // 行の頭に句読点や小さい字が来るときは、前の1文字を連れて行く
      const l = chars(line);
      if (NOSTART.test(p) && l.length > 1) { const last = l.pop(); lines.push(l.join("").trimEnd()); line = last + p; }
      else { lines.push(line.trimEnd()); line = p.trimStart(); }
    } else line += p;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}
// 行の長さをそろえる（最後に1文字だけ残さない）
function even(text, width, measure) {
  // 2行になるなら、読点のあとで切るのを優先する
  if (wrap(text, width, measure).length === 2) {
    const cut = [...text.matchAll(/[、。！？!?]/g)].map((m) => m.index + 1).filter((i) => i < text.length).map((i) => [text.slice(0, i), text.slice(i).trim()]).filter((l) => l[1] && l.every((x) => measure(x) <= width));
    if (cut.length) return cut.sort((a, b) => Math.max(...a.map(measure)) - Math.max(...b.map(measure)))[0];
  }
  const n = wrap(text, width, measure).length; let w = width;
  while (n > 1 && w > width * 0.5) { const l = wrap(text, w - width * 0.03, measure); if (l.length > n || l.some((x) => measure(x) > w)) break; w -= width * 0.03; }
  return wrap(text, w, measure);
}
// 1つの文を、幅・高さに収まるいちばん大きい字にする。measure(文, 大きさ)
export function fit(text, { width, height, max, min, gap = 1.3, measure }) {
  for (let size = max; ; size -= 2) {
    const m = (t) => measure(t, size), lines = even(text, width, m);
    if ((lines.length * size * gap <= height && lines.every((l) => m(l) <= width)) || size <= min) return { size, lines, height: lines.length * size * gap };
  }
}
// 公演名を枠いっぱいに。1行で十分大きければ1行、だめなら折り返す
export function layoutTitle(show, { width, height, measure, max = 150, min = 40 }) {
  const ws = titles(show);
  const at = (size) => {
    const sub = Math.max(34, Math.round(size * 0.42)), rows = [];
    ws.forEach((w, i) => {
      even(w.main, width, (t) => measure(t, size)).forEach((t, j) => rows.push({ t, size, h: size * 1.2 + (i && !j ? size * 0.35 : 0) }));
      if (w.sub) even(w.sub, width, (t) => measure(t, sub)).forEach((t) => rows.push({ t, size: sub, h: sub * 1.35, sub: true }));
    });
    return { size, rows, height: rows.reduce((a, r) => a + r.h, 0), one: rows.filter((r) => !r.sub).length === ws.length };
  };
  const ok = (r) => r.height <= height && r.rows.every((x) => measure(x.t, x.size) <= width);
  let wrapped = null;
  for (let s = max; s >= min; s -= 2) { const r = at(s); if (!ok(r)) continue; if (r.one && (s >= 76 || !wrapped)) return r; wrapped ??= r; }
  return wrapped ?? at(min);
}

// ---- 絵 ----  すべて線と色で描く。公式の写真・ロゴ・ポスターは使わない
const COLORS = { // 明るい色・中間・暗い色・幕の明るい所・幕の影
  花組: ["#ffb3d6", "#e0408c", "#6b0f42", "#d42a78", "#7d0f45"], 月組: ["#ffe58a", "#eda50f", "#6e3503", "#c22a3c", "#6d0f22"], 雪組: ["#a6f5cb", "#1fa36c", "#05402a", "#12885a", "#054029"],
  星組: ["#b0d6ff", "#3a76ea", "#0f2670", "#2a5fd0", "#0f2670"], 宙組: ["#e2c8ff", "#8e58e6", "#331670", "#7440cf", "#331670"],
};
const SERIF = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif CJK JP",serif', SANS = '"Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",system-ui,sans-serif';
export const W = 1080, H = 1350;
export function drawCard(g, s, { words = "", date = "" } = {}) {
  const [hi, mid, dark, cloth, fold] = COLORS[s.troupe], cx = W / 2, TAU = Math.PI * 2;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.save(); g.globalAlpha = 1; g.shadowBlur = 0; g.textAlign = "center"; g.textBaseline = "middle";
  let c = g.createRadialGradient(cx, 560, 40, cx, 600, 900); c.addColorStop(0, hi); c.addColorStop(0.42, mid); c.addColorStop(1, dark); g.fillStyle = c; g.fillRect(0, 0, W, H);
  // 光のすじ
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU, w = i % 2 ? 0.035 : 0.06; g.fillStyle = i % 2 ? "rgba(255,240,180,.3)" : "rgba(255,255,255,.2)";
    g.beginPath(); g.moveTo(cx, 600); g.lineTo(cx + Math.cos(a - w) * 1300, 600 + Math.sin(a - w) * 1300); g.lineTo(cx + Math.cos(a + w) * 1300, 600 + Math.sin(a + w) * 1300); g.fill();
  }
  // 題名のうしろを少し暗くして読みやすくする
  c = g.createRadialGradient(cx, 610, 60, cx, 610, 560); c.addColorStop(0, dark + "b8"); c.addColorStop(0.65, dark + "88"); c.addColorStop(1, dark + "00"); g.fillStyle = c; g.fillRect(0, 0, W, H);
  // きらめき
  const star = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, q = i % 2 ? r * 0.2 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  const lights = Array.from({ length: 90 }, () => [90 + rnd() * 900, 130 + rnd() * 750, rnd()]);
  for (const [x, y, q] of lights.slice(60)) { const r = 12 + q * 38; c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, "rgba(255,246,205,.4)"); c.addColorStop(1, "rgba(255,246,205,0)"); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // 文字の場所には星を置かない
  const sparkle = (clear) => lights.slice(0, 60).forEach(([x, y, q], i) => { const r = 9 + q * 24; if (!clear.some(([a, b, w, h]) => Math.abs(x - a) < w / 2 + r && y > b - r && y < b + h + r)) star(x, y, r, ["#fff", "#ffe9a3", hi][i % 3]); });
  // 左右の幕
  for (const d of [1, -1]) {
    g.save(); if (d < 0) { g.translate(W, 0); g.scale(-1, 1); }
    g.beginPath(); g.moveTo(0, 0); g.lineTo(190, 0); g.bezierCurveTo(170, 380, 105, 620, 62, 800); g.bezierCurveTo(100, 960, 120, 1150, 130, H); g.lineTo(0, H); g.closePath(); g.clip();
    c = g.createLinearGradient(0, 0, 190, 0); for (let i = 0; i <= 10; i++) c.addColorStop(i / 10, i % 2 ? cloth : fold); g.fillStyle = c; g.fillRect(0, 0, 240, H);
    g.restore(); g.save(); if (d < 0) { g.translate(W, 0); g.scale(-1, 1); }
    g.strokeStyle = "#f3d27a"; g.lineWidth = 7; g.beginPath(); g.moveTo(190, 0); g.bezierCurveTo(170, 380, 105, 620, 62, 800); g.bezierCurveTo(100, 960, 120, 1150, 130, H); g.stroke();
    g.lineWidth = 16; g.beginPath(); g.moveTo(0, 790); g.quadraticCurveTo(40, 822, 74, 796); g.stroke(); g.restore();
  }
  // 上の飾り幕
  for (let i = 0; i < 5; i++) {
    const x = i * 216; c = g.createLinearGradient(x, 0, x + 216, 0); [fold, cloth, cloth, cloth, fold].forEach((k, j) => c.addColorStop(j / 4, k)); g.fillStyle = c;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 216, 0); g.lineTo(x + 216, 46); g.quadraticCurveTo(x + 108, 150, x, 46); g.fill();
    g.strokeStyle = "#f3d27a"; g.lineWidth = 7; g.beginPath(); g.moveTo(x, 46); g.quadraticCurveTo(x + 108, 150, x + 216, 46); g.stroke();
  }
  const font = (size, f = SANS) => { g.font = `700 ${size}px ${f}`; };
  const measure = (f) => (t, size) => { font(size, f); return g.measureText(t).width; };
  const glow = (on) => { g.shadowColor = on ? "rgba(0,0,0,.65)" : "transparent"; g.shadowBlur = on ? 18 : 0; g.shadowOffsetY = on ? 4 : 0; };
  const box = { bottom: 0, fits: true };
  const block = (r, y, gap, f, col) => { g.fillStyle = col; for (const l of r.lines) { font(r.size, f); g.fillText(l, cx, y + (r.size * gap) / 2); if (g.measureText(l).width > 850) box.fits = false; y += r.size * gap; } return y; };
  // 誘いの言葉
  const inv = fit(words.trim() || DEFAULT_WORDS, { width: 720, height: 160, max: 51, min: 32, measure: measure(SANS) });
  const t = layoutTitle(s.show, { width: 820, height: 410, measure: measure(SERIF) }), wide = (l) => Math.max(...l.map(([x, size, f]) => measure(f)(x, size)));
  sparkle([[cx, 160 + (160 - inv.height) / 2, wide(inv.lines.map((x) => [x, inv.size, SANS])), inv.height], [cx, 344, 200, 68], [cx, 432 + (410 - t.height) / 2, wide(t.rows.map((x) => [x.t, x.size, SERIF])), t.height]]);
  glow(true); block(inv, 160 + (160 - inv.height) / 2, 1.3, SANS, "#fff");
  // 組
  g.fillStyle = "#f3d27a"; glow(false); g.beginPath(); g.roundRect(cx - 100, 344, 200, 68, 34); g.fill(); g.fillStyle = dark; font(44); g.fillText(s.troupe, cx, 380);
  // 公演名
  let y = 432 + (410 - t.height) / 2; if (t.height > 410) box.fits = false; glow(true);
  for (const r of t.rows) { const yy = y + r.h - r.size * 0.6; font(r.size, SERIF); if (g.measureText(r.t).width > 822) box.fits = false; if (r.sub) g.fillStyle = "#ffe9a3"; else { c = g.createLinearGradient(0, yy - r.size / 2, 0, yy + r.size / 2); c.addColorStop(0, "#fff"); c.addColorStop(0.55, "#fff6d6"); c.addColorStop(1, "#ffd970"); g.fillStyle = c; } g.fillText(r.t, cx, yy); y += r.h; }
  glow(false);
  // 花
  const flower = (x, y0, r, col) => { for (let i = 0; i < 5; i++) { g.save(); g.translate(x, y0); g.rotate((i / 5) * TAU - Math.PI / 2); const q = g.createRadialGradient(r * 0.2, 0, 2, r * 0.6, 0, r * 0.8); q.addColorStop(0, "#fff"); q.addColorStop(0.45, col); q.addColorStop(1, mid); g.fillStyle = q; g.beginPath(); g.ellipse(r * 0.58, 0, r * 0.5, r * 0.4, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = "#ffe27a"; g.beginPath(); g.arc(x, y0, r * 0.17, 0, TAU); g.fill(); };
  const leaf = (x, y0, r, a) => { g.save(); g.translate(x, y0); g.rotate(a); g.fillStyle = "#2f8f63"; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * 0.6, -r * 0.45, r * 1.3, 0); g.quadraticCurveTo(r * 0.6, r * 0.45, 0, 0); g.fill(); g.restore(); };
  // 下の案内
  g.fillStyle = "#fffaf0"; g.strokeStyle = "#f3d27a"; g.lineWidth = 8; g.beginPath(); g.roundRect(80, 890, 920, 350, 36); g.fill(); g.stroke();
  const rows = [[s.venue.replace(/[（(].*$/, ""), 70, "#1f1a24"], [period(s), 52, "#1f1a24"], ...(date ? [[`行きたい日　${jd(date)}`, 56, cloth]] : [])];
  const fr = rows.map(([x, max, col]) => ({ ...fit(x, { width: 760, height: 100, max, min: 34, gap: 1.25, measure: measure(SANS) }), col })), all = fr.reduce((a, r) => a + r.height, 0) + (fr.length - 1) * 16;
  y = 890 + (350 - all) / 2; if (all > 330) box.fits = false; for (const r of fr) y = block(r, y, 1.25, SANS, r.col) + 16;
  for (const d of [1, -1]) { const X = (x) => (d > 0 ? x : W - x); for (const [x, yy, a] of [[60, 1190, -0.6], [150, 1262, 0.1], [40, 1080, -1.2]]) leaf(X(x), yy, 70, d > 0 ? a : Math.PI - a); flower(X(62), 1238, 78, hi); flower(X(168), 1282, 56, "#fff"); flower(X(48), 1118, 50, "#fff"); flower(X(46), 888, 46, hi); }
  font(32); g.fillStyle = "#fff"; g.fillText("ファンの手作りカード（非公式）", cx, 1300); g.restore();
  return box;
}
