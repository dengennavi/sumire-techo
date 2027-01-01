// 席の番号 → 席種・位置・見え方
// 席の並びは公式座席表のPDF（2027-01-01確認）と全列・全ブロックで照合した。席種ごとの合計が公式の席数と一致することもテストで確かめている。
const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const THEATERS = {
  taka: { name: "宝塚大劇場", rows: { 1: 31, 2: 17 }, gaps: { 1: [21], 2: [7] }, price: { SS: 14000, "S+": 10500, S: 8000, A: 5500, B: 3500 } },
  tokyo: { name: "東京宝塚劇場", rows: { 1: 24, 2: 16 }, gaps: { 1: [20], 2: [6, 11] }, price: { SS: 14000, S: 11000, A: 5500, B: 3500 } },
};
export const BLOCK_NAME = { LL: "下手のいちばん端", L: "下手（左）", SL: "中央の左どなり", C: "中央", SR: "中央の右どなり", R: "上手（右）", RR: "上手のいちばん端" };

// ある列の各ブロックの席数。ない列は 0
export function seatCounts(t, floor, row) {
  const max = THEATERS[t]?.rows[floor];
  if (!max || !Number.isInteger(row) || row < 1 || row > max) return null;
  if (t === "taka" && floor === 1) {
    const side = row === 1 ? 0 : row <= 11 ? [4, 4, 5, 6, 6, 7, 7, 8, 9, 10][row - 2] : row === 12 ? 11 : row <= 29 ? 12 : 11;
    const sub = row === 1 ? 6 : row <= 4 ? 8 : row <= 9 ? 9 : row <= 14 ? 10 : row <= 19 ? 11 : row <= 29 ? 12 : row === 30 ? 11 : 0;
    const c = row <= 29 ? (row % 2 ? 11 : 12) : 0, e = row >= 22 && row <= 29 ? 3 : 0;
    return { LL: e, L: side, SL: sub, C: c, SR: sub, R: side, RR: e };
  }
  if (t === "taka") {
    const side = row <= 4 ? 9 : row <= 9 ? 10 : row <= 13 ? 11 : 12;
    const sub = row <= 4 ? 9 : row <= 7 ? 10 : row === 8 ? 11 : row === 9 ? 10 : row <= 15 ? 11 : row === 16 ? 9 : 8;
    const c = row === 17 ? 0 : row === 16 ? 13 : row % 2 ? 12 : 11;
    const e = row <= 7 ? 6 : row < 11 ? 0 : [3, 4, 4, 3, 3, 3, 2][row - 11];
    return { LL: e, L: side, SL: sub, C: c, SR: sub, R: side, RR: e };
  }
  if (floor === 1) {
    const side = row <= 9 ? [10, 11, 13, 15, 16, 17, 17, 18, 18][row - 1] : row <= 20 ? 19 : row <= 23 ? 14 : 15;
    const c = row <= 20 ? (row % 2 ? 20 : 19) : [18, 17, 16, 0][row - 21];
    return { L: side, C: c, R: side };
  }
  const e = row <= 6 ? 4 : row < 9 ? 0 : row <= 10 ? 3 : row === 11 ? 2 : 3;
  return { LL: e, L: row === 16 ? 18 : 17, C: row === 16 ? 0 : 16, R: row === 16 ? 18 : 17, RR: e };
}
const START = { taka: { L: 1, SL: 21, C: 41, SR: 61, R: 81 }, tokyo: { LL: 1, L: 11, C: 31, R: 51, RR: 71 } };
// 東京2階7〜9列は、出入口（2-2・2-3）のぶん席がない
const hole = (t, f, row, n) => t === "tokyo" && f === 2 && row >= 7 && row <= 9 && ((n >= 17 && n <= 22) || (n >= 56 && n <= 61));
const wheel = (t, f, row, n) => t === "tokyo" && f === 1 && row === 20 && ((n >= 11 && n <= 14) || (n >= 66 && n <= 69));

export function grade(t, floor, row, block) {
  if (t === "taka") {
    if (floor === 1) return row <= 7 && ["SL", "C", "SR"].includes(block) ? "SS" : row <= 21 ? "S+" : "S";
    return row >= 10 ? "B" : row >= 8 || block === "LL" || block === "RR" ? "A" : "S";
  }
  if (floor === 1) return row <= 7 && block === "C" ? "SS" : "S";
  return row <= 6 ? "S" : row <= 11 ? "A" : "B";
}
// その列にある番号の範囲（入れ間違いのとき見せる）
export function numbersIn(t, floor, row) {
  const c = seatCounts(t, floor, row);
  if (!c) return "";
  const out = [];
  for (const b of ["LL", "L", "SL", "C", "SR", "R", "RR"]) {
    if (!c[b]) continue;
    const s = START[t][b], p = b === "LL" ? "L" : "R";
    if (!s) { out.push(`${p}1〜${p}${c[b]}`); continue; }
    let from = null;
    for (let n = s; n <= s + c[b]; n++) {
      const ok = n < s + c[b] && !hole(t, floor, row, n);
      if (ok && from === null) from = n;
      if (!ok && from !== null) { out.push(`${from}〜${n - 1}`); from = null; }
    }
  }
  return out.join("、");
}
export function parseNumber(s) {
  const m = String(s ?? "").normalize("NFKC").trim().toUpperCase().replace(/番$/, "").match(/^([LR]?)\s*(\d{1,2})$/);
  return m ? { side: m[1], n: Number(m[2]) } : null;
}
export function findSeat(t, floor, row, number) {
  const c = seatCounts(t, floor, row), p = parseNumber(number);
  if (!c) return { ok: false, why: "row" };
  if (!p || p.n < 1) return { ok: false, why: "number" };
  let block, i;
  if (p.side) {
    if (t !== "taka") return { ok: false, why: "number" };
    block = p.side === "L" ? "LL" : "RR"; i = p.n;
  } else {
    [block] = Object.entries(START[t]).filter(([, s]) => p.n >= s).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!block) return { ok: false, why: "number" };
    i = p.n - START[t][block] + 1;
  }
  const count = c[block] ?? 0;
  if (i < 1 || i > count || hole(t, floor, row, p.n)) return { ok: false, why: "number" };
  const g = grade(t, floor, row, block), first = i === 1, last = i === count;
  // 端のブロックの壁側（大劇場は L1 と、R のいちばん大きい番号）
  const wall = (block === "LL" && first) || (block === "RR" && last);
  const outer = (block === "L" && first) || (block === "R" && last);
  return { ok: true, t, floor, row, block, i, count, label: `${p.side}${p.n}`, n: p.n, grade: g, price: THEATERS[t].price[g], aisle: ((first || last) && !wall && !outer) || (block === "L" && first && c.LL > 0) || (block === "R" && last && c.RR > 0), wall, wheel: wheel(t, floor, row, p.n) };
}

// 見え方の感想。件数は「人の数」。同じ人の別の記事や書き込みは1件に数える。文は言い換えで、2027-01-01に原文と1件ずつ照合した
export const SOURCES = {
  // 宝塚大劇場
  maro: "声", // maropage.site takarazuka-grand-theatre-splus / -s / -a
  yahoo: "声", // news.yahoo.co.jp/expert/articles/a3ab94f724a783a8a6f809ebcc154b8b7c9bf0b4（2022年）
  gk: "声", // note.com/g_k539/n/nb8452a64d311
  natu: "声", // ameblo.jp/natuyuiran entry-12856791124 / entry-12830934660
  atelier: "声", // ateliersora.com/daigekijo-seat/（2026年）
  waffle: "声", // waffleandtakarazuka.hatenablog.com/entry/2026/01/06/210822
  c30a: "声", c30b: "声", c30c: "声", // 知恵袋 q12328250312（2026年）
  cL1: "声", cL2: "声", cL3: "声", cL4: "声", cL5: "声", // 知恵袋 q11328434586（2026年）
  // 東京宝塚劇場
  yuri: "声", // note.com/yuri7748/n/na5a5813dd432（2021年）
  sachi: "声", // takarazuka.tokyo/entry/2023/02/13/183412
  kahori: "声", // zukatalk.hatenablog.com/entry/2020/08/31/165824
  turandot: "声", // turandotstella.hatenablog.com/entry/tokyo-takarazuka-seat（2024年）
  somu: "声", // standonmark99.com/2020/08/03/3111/
  c15a: "声", c15b: "声", c15c: "声", // 知恵袋 q14323008984（2025年）
  c23a: "声", c23b: "声", // 知恵袋 q14308289694（2024年）
  cBa: "声", cBb: "声", cBc: "声", // 知恵袋 q14284709814（2023年）
  c1a: "声", c1b: "声", // 知恵袋 q10139039905（2014年）
  m1: "まとめ記事", // souda-kansai.com/archives/1713
  m2: "まとめ記事", // figure-skating-life.com/toho_saikai_zaseki-4659
};
// row:true はその列そのものの感想、false は近い範囲の感想。split:true は意見が割れているもの
const N = (t, f, rows, blocks, row, src, text, split = false) => ({ t, f, rows, blocks, row, src: src.split(" "), text, split });
export function countLabel(x) {
  const n = (k) => x.src.filter((s) => SOURCES[s] === k).length;
  return [["声", n("声")], ["まとめ記事", n("まとめ記事")]].filter((a) => a[1]).map((a) => `${a[0]}${a[1]}件`).join("・") + (x.split ? "・意見が割れています" : "");
}
const MID = ["SL", "C", "SR"], SIDE = ["L", "R"], NUM = ["L", "SL", "C", "SR", "R"], END = ["LL", "RR"], T3 = ["L", "C", "R"];
export const NOTES = [
  N("taka", 1, [1, 7], MID, false, "yahoo natu", "とても近い席です。舞台の端や花道まで見るには、首を大きく動かすことになるそうです。"),
  N("taka", 1, [2, 2], ["C"], true, "gk", "1列目と同じ高さなので、前の人の頭で舞台や銀橋が隠れることがあったそうです。"),
  N("taka", 1, [3, 3], ["C"], true, "gk", "3列目から1段高くなり、1・2列目よりずっと見やすいそうです。"),
  N("taka", 1, [2, 10], SIDE, false, "maro yahoo", "自分の側の花道がとても近い席です。反対側は見えにくくなるそうです。"),
  N("taka", 1, [8, 10], MID, true, "maro atelier", "オペラグラスなしでも楽しめる近さだそうです。"),
  N("taka", 1, [11, 14], NUM, true, "maro", "近さと見渡しやすさのつり合いがよく、左右の端でも切れる所はほとんどないそうです。"),
  N("taka", 1, [13, 13], ["C"], true, "gk", "とても見やすい席だそうです。肉眼では表情がぼんやりで、5倍のオペラグラスでよく見えたそうです。"),
  N("taka", 1, [15, 21], SIDE, true, "maro atelier", "自分の側の花道の外側や、反対側の場面が見えにくいことがあるそうです。細かい表情はオペラグラスで。"),
  N("taka", 1, [15, 21], MID, true, "maro natu atelier gk", "全体が見やすい距離だそうです。前の人で一部が隠れることもあります。細かい表情はオペラグラスで。"),
  N("taka", 1, [22, 22], NUM, true, "maro yahoo natu atelier", "前が広い通路なので、前の人の頭が気になりにくく、見やすいそうです。表情はオペラグラスで。"),
  N("taka", 1, [23, 29], NUM, false, "maro yahoo natu", "「段差があり、意外と見づらくない」という人と、「前の人の頭で見えにくい」「やや見づらい」という人がいます。表情はオペラグラスがほしい距離です。", true),
  N("taka", 1, [29, 29], SIDE, true, "yahoo c30c", "前の人の頭で隠れて、見えにくかったそうです。"),
  N("taka", 1, [22, 29], END, false, "natu", "通路側の席は、前の席と重なりにくく見やすいそうです。"),
  N("taka", 1, [30, 31], ["L", "SL", "SR", "R"], false, "atelier waffle c30a c30b", "2026年にできた、舞台から遠い席です。「見え方は悪くない」という人と、「前の人の頭で銀橋が見えにくかった」という人がいます。オペラグラスがほしい距離です。", true),
  N("taka", 2, [1, 7], NUM, false, "maro yahoo atelier", "舞台全体がよく見えます。1階の後ろより、前の人の頭が気になりにくいそうです。"),
  N("taka", 2, [1, 1], NUM, true, "natu atelier", "前に人がいません。「身長150cmほどで、手すりが銀橋に重なった」という人と、「大人なら気にならない」という人がいます。", true),
  N("taka", 2, [1, 7], END, false, "maro yahoo natu cL1 cL2 cL3 cL4 cL5", "「見やすい」「料金のわりに舞台が近い」という声が多い席です。自分の側の花道は切れやすいそうです。"),
  N("taka", 2, [8, 8], NUM, true, "yahoo natu", "前が通路で一段上がっていて、見やすいそうです。"),
  N("taka", 2, [9, 9], NUM, true, "natu", "切れる所が少なく、見やすいそうです。"),
  N("taka", 2, [10, 17], NUM, false, "natu atelier", "遠い席です。踊りの隊形は見やすい一方、舞台の上のほうが切れるそうです。"),
  N("taka", 2, [10, 10], ["C"], true, "atelier", "B席のいちばん前で、全体がよく見えるそうです。表情を見るにはオペラグラスが要ります。"),
  N("taka", 2, [10, 13], NUM, false, "yahoo", "13列目くらいまでは、8倍くらいのオペラグラスで顔も見えるそうです。"),
  N("taka", 2, [16, 16], NUM, true, "yahoo", "顔を大きく見たいときは、倍率の高いオペラグラスがほしくなるそうです。"),
  N("taka", 2, [11, 11], ["RR"], true, "gk", "R3は銀橋がまったく見えず、隣のR2はだいたい見えたそうです。"),
  N("tokyo", 1, [1, 7], ["C"], false, "sachi m1", "とても近く、迫力があるそうです。見上げる形になるので、首が疲れることがあります。"),
  N("tokyo", 1, [1, 5], SIDE, false, "m1 m2", "自分の側の花道がすぐ近くです。舞台のほうは、見づらいことや前の人で隠れることがあるそうです。"),
  N("tokyo", 1, [5, 5], SIDE, true, "turandot", "表情まで見える近さで迫力があるそうです。少し見上げる形になり、やや疲れやすいとのことです。"),
  N("tokyo", 1, [8, 10], T3, false, "m1", "10列目くらいまでは、肉眼で表情が分かるという人が多いそうです。"),
  N("tokyo", 1, [9, 9], ["R"], true, "sachi", "舞台が近く、音もよく届いたそうです。"),
  N("tokyo", 1, [15, 15], ["C"], true, "yuri", "全体を見るのに、ちょうどよい距離だそうです。"),
  N("tokyo", 1, [15, 15], ["L"], true, "c15a c15b", "「前の人の頭で舞台の中央が見えなかった」という人と、「段差があり、そこまで見づらくない」という人がいます。", true),
  N("tokyo", 1, [16, 16], ["L"], true, "m2", "前の人の頭で、舞台の一部が隠れたという感想があります。"),
  N("tokyo", 1, [17, 20], T3, false, "sachi c15b", "「17〜19列は見えにくい」という人と、「19列の中央や20列の上手は見やすかった」という人がいます。", true),
  N("tokyo", 1, [21, 21], T3, true, "c15c m1", "前が通路なので、前の人の頭が気になりにくいそうです。"),
  N("tokyo", 1, [21, 24], T3, false, "turandot m2", "2階席が頭の上にかぶさり、圧迫感があるそうです。表情はオペラグラスで。"),
  N("tokyo", 1, [23, 23], ["C", "R"], true, "yuri", "遠さはあるものの、全体は見やすかったそうです。"),
  N("tokyo", 1, [23, 23], ["R"], true, "c23a c23b", "舞台からは距離があります。前の人によっては、中央が見えないこともあるそうです。"),
  N("tokyo", 2, [1, 6], T3, false, "yuri turandot m2", "舞台全体がよく見えます。踊りの隊形もきれいに見えるそうです。"),
  N("tokyo", 2, [1, 1], T3, true, "kahori turandot c1a c1b", "「見やすくておすすめ」という人と、「背が低いと手すりが気になる」という人がいます。小柄な人は、銀橋の足元が隠れたそうです。", true),
  N("tokyo", 2, [1, 1], ["LL"], true, "sachi", "舞台がとても近く、反対側（上手）の花道と銀橋がよく見えたそうです。"),
  N("tokyo", 2, [2, 2], ["C"], true, "yuri", "全体がよく見え、舞台もわりと近く感じたそうです。"),
  N("tokyo", 2, [4, 4], ["L"], true, "m2", "舞台の奥まで見える一方、下手の花道の端は切れたという感想があります。"),
  N("tokyo", 2, [6, 6], ["L"], true, "yuri", "大階段の上で待つ人が、ぎりぎり見えたそうです。上手側は見えにくく感じたとのことです。"),
  N("tokyo", 2, [7, 7], ["R"], true, "yuri", "前に人がいなくて楽だそうです。背の低い人は、手すりが気になるかもしれないとのことです。"),
  N("tokyo", 2, [8, 8], ["L", "C"], true, "yuri", "値段のわりに見やすいそうです。大階段の上で待つ人は見えません。"),
  N("tokyo", 2, [9, 9], ["L", "C"], true, "yuri", "見やすいそうです。"),
  N("tokyo", 2, [10, 10], ["R"], true, "yuri m2", "60番は前が出入口で、前の人にさえぎられず快適だったそうです。"),
  N("tokyo", 2, [11, 11], ["C"], true, "yuri", "A席のいちばん後ろでも、かなり見やすいそうです。"),
  N("tokyo", 2, [12, 16], ["LL", "L", "C", "R", "RR"], false, "turandot cBa cBb cBc", "遠めなので、オペラグラスがほしい席です。大階段のいちばん上と、自分の側の花道は切れやすいそうです。"),
  N("tokyo", 2, [12, 12], ["C"], true, "sachi m2", "B席のいちばん前です。「全体が見えてとてもよかった」という感想と、「手すりで銀橋が見えにくい」という感想があります。", true),
  N("tokyo", 2, [13, 13], ["L"], true, "yuri", "気になる所なく楽しめたそうです。"),
  N("tokyo", 2, [15, 15], ["C"], true, "yuri", "中央のいちばん後ろの列です。初めての人を連れて行くには遠かったそうです。"),
  N("tokyo", 2, [16, 16], ["L", "R"], true, "somu", "とても遠く、大階段の上のほうにいる人は足元しか見えなかったそうです。階段は急で、出入口からも遠いとのことです。"),
];
export function viewNotes(s) {
  const hit = NOTES.filter((x) => x.t === s.t && x.f === s.floor && s.row >= x.rows[0] && s.row <= x.rows[1] && x.blocks.includes(s.block));
  return { row: hit.filter((x) => x.row), near: hit.filter((x) => !x.row) };
}
// 当たった席の楽しみ方（このサイトからの提案。貸出の料金は公式）
export function tips(s) {
  const l = [], left = ["LL", "L"].includes(s.block), right = ["RR", "R"].includes(s.block), front = s.floor === 1 && s.row <= 10;
  if (left || right) l.push(`${left ? "下手（左）" : "上手（右）"}の花道の出入りに注目。反対側の場面は、無理に追わず舞台全体を見るのも手です。`);
  if (front && !left && !right) l.push("銀橋を渡る人の表情と衣装を、肉眼でゆっくり。");
  if (s.floor === 1 && s.row > 10) l.push("場面の始まりは肉眼で全体を、歌や決めの場面はオペラグラスで表情を。");
  if (s.floor === 2) l.push("上から見る踊りの隊形と、床に映る照明に注目。");
  if (s.floor === 2 || s.row > 10) l.push("オペラグラスは劇場でも借りられます（500円。ほかに保証料5,000円が要り、返すと戻ります。現金のみ）。");
  if (s.floor === 2 && s.row === 1) l.push("手すりが気になっても、前に乗り出さず、深く座って見ましょう。");
  if (s.wall && s.t === "taka") l.push("壁側の席です。壁の側からは出入りできないという声があります。お手洗いは開演前にすませておくと落ち着きます。");
  return l;
}

// 目的別。z は図で色をつける範囲 [階, 列から, 列まで, ブロック]。kind は根拠の種類
export const PURPOSES = [
  { id: "first", name: "初めて観る", taka: { good: "1階11〜14列目、1階22列目、2階のS席", bad: "立見", z: [[1, 11, 14, NUM], [1, 22, 22, NUM], [2, 1, 7, NUM]] }, tokyo: { good: "1階15列目前後の中央、2階のS席", bad: "2階のいちばん後ろ、立見", z: [[1, 11, 16, ["C"]], [2, 1, 6, T3]] }, why: "全体と表情の両方を楽しみやすい所です。公演は約3時間あるので、立見は2回目からがおすすめです。", kind: "感想をもとにした提案" },
  { id: "face", name: "表情を近くで見たい", taka: { good: "1階の10列目くらいまで", bad: "1階の後ろ、2階", z: [[1, 1, 10, NUM]] }, tokyo: { good: "1階の10列目くらいまで", bad: "1階の後ろ、2階", z: [[1, 1, 10, T3]] }, why: "大劇場では「13〜15列目くらいまで肉眼で見える」という声が3件、「13列目では表情がぼんやり」が1件ありました。視力で変わります。", kind: "感想" },
  { id: "all", name: "踊りや全体を見たい", taka: { good: "2階のS席（1〜7列目）", bad: "1階のいちばん前", z: [[2, 1, 7, NUM]] }, tokyo: { good: "2階のS席（1〜6列目）", bad: "1階のいちばん前", z: [[2, 1, 6, T3]] }, why: "上から踊りの隊形が見えます。最前方は近すぎて、全体が目に入りにくいそうです。", kind: "感想" },
  { id: "hana", name: "花道の近くがいい", taka: { good: "1階の左右の端、10列目くらいまで", bad: "2階の左右の端", z: [[1, 2, 10, SIDE]] }, tokyo: { good: "1階の左右の端、5列目くらいまで", bad: "2階の後ろの端", z: [[1, 1, 5, SIDE]] }, why: "自分の側の花道が近くなります。そのかわり、反対側は見えにくくなります。", kind: "感想（東京はまとめ記事）" },
  { id: "cheap", name: "費用をおさえたい", taka: { good: "B席 3,500円、A席 5,500円（2階の左右の端は、舞台が近いという声が多い席）", bad: "体力に心配がある日の立見（3,500円）", z: [[2, 8, 17, NUM], [2, 11, 17, END], [2, 1, 7, END]] }, tokyo: { good: "B席 3,500円、A席 5,500円、立見 1,500円", bad: "体力に心配がある日の立見", z: [[2, 7, 16, ["LL", ...T3, "RR"]]] }, why: "同じ公演をもう一度観るときにも選びやすい席です。オペラグラスを用意しましょう。", kind: "料金は公式" },
  { id: "small", name: "小柄・前の人が気になる", taka: { good: "1階22列目（前が通路）、2階の2列目から", bad: "1階2列目（1列目と同じ高さという声）、1階の後ろ、2階1列目（手すり）、立見（前に約115cmの柵）", z: [[1, 22, 22, NUM], [2, 2, 9, NUM]] }, tokyo: { good: "1階21列目（前が通路）、2階の2〜6列目", bad: "2階1列目と12列目（手すり）、1階17〜19列目（意見が割れています）、立見（前に125cmの柵）", z: [[1, 21, 21, T3], [2, 2, 6, T3]] }, why: "2階は1階より傾きがあり、前の人の頭が重なりにくいそうです。前が通路の列も見やすいという声があります。", kind: "感想（立見の柵は公式）" },
  { id: "kids", name: "子どもと観る", taka: { good: "2階の2列目からのS席と、無料の座席クッション（身長135cm以下）", bad: "1階で、前に大人が座る席", z: [[2, 2, 7, NUM]], why: "3歳から席の券が要ります。子ども料金の案内は、公式で見当たりません。小さい子は、劇場の向かいの託児所（チャイルドルーム・予約制）も選べます。" }, tokyo: { good: "2階の2列目からのS席と、無料の座席クッション（身長140cm以下）", bad: "1階で、前に大人が座る席", z: [[2, 2, 6, T3]], why: "3歳から席の券が要ります。子ども料金の案内は、公式で見当たりません。東京宝塚劇場に託児所はありません。" }, why: "3歳から席の券が要ります。", kind: "クッション・席の券・託児所は公式、席は提案" },
  { id: "legs", name: "階段がつらい", taka: { good: "1階席の、段差なしで行ける扉（1-2〜1-7）に近い席", bad: "2階の後ろ、立見", z: [] }, tokyo: { good: "1階席の、段差なしで行ける扉（1-2〜1-5）に近い席", bad: "2階席（階段が急だという声が2件）、立見", z: [] }, why: "扉までは段差なしで行けます。扉から先は、階段を使う席もあると公式に書かれています。買う前に、希望の席まで階段があるかを劇場に聞いてください。", kind: "扉までは公式、席は提案", link: true },
];

// 自作の略図。縮尺は正確ではない
const X = { taka: { LL: [8, 24], L: [28, 88], SL: [92, 132], C: [136, 184], SR: [188, 228], R: [232, 292], RR: [296, 312] }, tokyo: { LL: [8, 24], L: [28, 118], C: [122, 198], R: [202, 292], RR: [296, 312] } };
const Y = { 1: [62, 182], 2: [214, 296] };
export function yOf(t, f, row) { const [a, b] = Y[f], g = THEATERS[t].gaps[f], u = (b - a - g.length * 6) / THEATERS[t].rows[f]; return [a + (row - 1) * u + g.filter((x) => row > x).length * 6, u]; }
export function diagram(t, { seat = null, zones = [] } = {}) {
  let o = "";
  for (const f of [1, 2]) for (const b of Object.keys(X[t])) for (const row of r(1, THEATERS[t].rows[f])) {
    if (!(seatCounts(t, f, row)[b] > 0)) continue;
    const [x1, x2] = X[t][b], [y, u] = yOf(t, f, row), on = zones.some(([zf, a, c, bs]) => zf === f && row >= a && row <= c && bs.includes(b));
    o += `<rect x="${x1}" y="${y.toFixed(1)}" width="${x2 - x1}" height="${(u - 0.8).toFixed(1)}" class="${on ? "on" : "st"}"/>`;
  }
  if (seat?.ok) {
    const [x1, x2] = X[t][seat.block], [y, u] = yOf(t, seat.floor, seat.row), x = x1 + ((seat.i - 0.5) / seat.count) * (x2 - x1);
    o += `<circle cx="${x.toFixed(1)}" cy="${(y + u / 2).toFixed(1)}" r="7" class="me"/>`;
  }
  const label = seat?.ok ? `${THEATERS[t].name} ${seat.floor}階${seat.row}列${seat.label}番のおよその位置` : `${THEATERS[t].name}のおすすめの範囲の略図`;
  return `<svg viewBox="0 0 320 304" role="img" aria-label="${label}"><path d="M70 6H250L262 38H58Z" class="stage"/><path d="M58 38Q160 62 262 38" class="gin"/><path d="M58 24L22 46M262 24L298 46" class="gin"/><text x="160" y="26">舞台</text><text x="160" y="59" class="s">銀橋</text><text x="22" y="20" class="s">花道</text><text x="298" y="20" class="s">花道</text><text x="22" y="58" class="s">下手</text><text x="298" y="58" class="s">上手</text>${o}<text x="160" y="208" class="s">↑1階　　↓2階</text></svg>`;
}
