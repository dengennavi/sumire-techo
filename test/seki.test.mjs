import test from "node:test";
import assert from "node:assert/strict";
import { THEATERS, seatCounts, grade, findSeat, numbersIn, parseNumber, viewNotes, countLabel, NOTES, SOURCES, PURPOSES, diagram, tips } from "../scripts/seki.mjs";

const g = (...a) => { const s = findSeat(...a); return s.ok ? s.grade : "なし"; };
const totals = (t, f) => { const o = {}; for (let r = 1; r <= THEATERS[t].rows[f]; r++) for (const b of Object.keys(seatCounts(t, f, r))) for (let n = 1; n <= 99; n++) for (const p of b === "LL" && t === "taka" ? ["L"] : b === "RR" && t === "taka" ? ["R"] : [""]) { const s = findSeat(t, f, r, p + n); if (s.ok && s.block === b && !s.wheel) o[s.grade] = (o[s.grade] ?? 0) + 1; } return o; };

test("1席ずつ数えた合計が、公式座席表の席数と階ごとに一致する（車いすスペースは除く）", () => {
  assert.deepEqual(totals("taka", 1), { SS: 194, "S+": 825, S: 590 });
  assert.deepEqual(totals("taka", 2), { S: 345, A: 189, B: 476 });
  assert.deepEqual(totals("tokyo", 1), { SS: 137, S: 1098 });
  assert.deepEqual(totals("tokyo", 2), { S: 348, A: 230, B: 266 });
});
// 公式座席表のPDFから、図形の数字を機械で数えた値（左の外側・左・左中・中央の順。左右は同じ）
test("列ごとの席数が、公式座席表の図と一致する", () => {
  const col = (t, f, b) => Array.from({ length: THEATERS[t].rows[f] }, (_, i) => seatCounts(t, f, i + 1)[b]);
  const x = (n, k) => Array(k).fill(n), alt = (a, b, k) => Array.from({ length: k }, (_, i) => (i % 2 ? b : a));
  assert.deepEqual(col("taka", 1, "LL"), [...x(0, 21), ...x(3, 8), 0, 0]);
  assert.deepEqual(col("taka", 1, "L"), [0, 4, 4, 5, 6, 6, 7, 7, 8, 9, 10, 11, ...x(12, 17), 11, 11]);
  assert.deepEqual(col("taka", 1, "SL"), [6, 8, 8, 8, ...x(9, 5), ...x(10, 5), ...x(11, 5), ...x(12, 10), 11, 0]);
  assert.deepEqual(col("taka", 1, "C"), [...alt(11, 12, 29), 0, 0]);
  assert.deepEqual(col("taka", 2, "LL"), [...x(6, 7), 0, 0, 0, 3, 4, 4, 3, 3, 3, 2]);
  assert.deepEqual(col("taka", 2, "L"), [...x(9, 4), ...x(10, 5), ...x(11, 4), ...x(12, 4)]);
  assert.deepEqual(col("taka", 2, "SL"), [...x(9, 4), ...x(10, 3), 11, 10, ...x(11, 6), 9, 8]);
  assert.deepEqual(col("taka", 2, "C"), [...alt(12, 11, 15), 13, 0]);
  assert.deepEqual(col("tokyo", 1, "L"), [10, 11, 13, 15, 16, 17, 17, 18, 18, ...x(19, 11), 14, 14, 14, 15]);
  assert.deepEqual(col("tokyo", 1, "C"), [...alt(20, 19, 20), 18, 17, 16, 0]);
  assert.deepEqual(col("tokyo", 2, "LL"), [...x(4, 6), 0, 0, 3, 3, 2, ...x(3, 5)]);
  assert.deepEqual(col("tokyo", 2, "L"), [...x(17, 15), 18]);
  assert.deepEqual(col("tokyo", 2, "C"), [...x(16, 15), 0]);
  for (const t of ["taka", "tokyo"]) for (const f of [1, 2]) for (const [a, b] of [["L", "R"], ["LL", "RR"], ["SL", "SR"]]) if (seatCounts(t, f, 1)[a] !== undefined) assert.deepEqual(col(t, f, a), col(t, f, b));
});
test("席種の境目：宝塚大劇場", () => {
  // 1階7列目と8列目、SS席の左右の端とS+席
  for (const n of ["21", "29", "41", "51", "61", "69"]) assert.equal(g("taka", 1, 7, n), "SS", n);
  for (const n of ["1", "7", "81", "87"]) assert.equal(g("taka", 1, 7, n), "S+", n);
  for (const n of ["1", "21", "41", "52", "69", "81"]) assert.equal(g("taka", 1, 8, n), "S+", n);
  // 中通路（21列目と22列目）
  for (const n of ["1", "12", "32", "51", "92"]) { assert.equal(g("taka", 1, 21, n), "S+", n); assert.equal(g("taka", 1, 22, n), "S", n); }
  for (const n of ["L1", "L3", "R1", "R3"]) { assert.equal(g("taka", 1, 21, n), "なし"); assert.equal(g("taka", 1, 22, n), "S"); assert.equal(g("taka", 1, 29, n), "S"); assert.equal(g("taka", 1, 30, n), "なし"); }
  assert.equal(g("taka", 1, 31, "11"), "S");
  // 2階：端のL・RはA席、7と8、9と10の境目
  for (const n of ["L1", "L6", "R1", "R6"]) { assert.equal(g("taka", 2, 1, n), "A"); assert.equal(g("taka", 2, 7, n), "A"); assert.equal(g("taka", 2, 8, n), "なし"); }
  for (const n of ["1", "10", "45", "70", "90"]) { assert.equal(g("taka", 2, 7, n), "S", n); assert.equal(g("taka", 2, 8, n), "A", n); assert.equal(g("taka", 2, 9, n), "A", n); assert.equal(g("taka", 2, 10, n), "B", n); }
  assert.equal(g("taka", 2, 11, "L3"), "B"); assert.equal(g("taka", 2, 17, "R2"), "B");
});
test("席種の境目：東京宝塚劇場", () => {
  for (const n of ["31", "50"]) assert.equal(g("tokyo", 1, 7, n), "SS");
  for (const n of ["27", "51", "67"]) assert.equal(g("tokyo", 1, 7, n), "S");
  assert.equal(g("tokyo", 1, 8, "31"), "S"); assert.equal(g("tokyo", 1, 24, "11"), "S");
  for (const n of ["11", "40", "67"]) { assert.equal(g("tokyo", 2, 6, n), "S"); assert.equal(g("tokyo", 2, 7, n), "A"); assert.equal(g("tokyo", 2, 11, n), "A"); assert.equal(g("tokyo", 2, 12, n), "B"); }
  for (const n of ["1", "71"]) { assert.equal(g("tokyo", 2, 6, n), "S"); assert.equal(g("tokyo", 2, 11, n), "A"); assert.equal(g("tokyo", 2, 12, n), "B"); }
});
test("各列・各ブロックの端の番号は通り、その1つ外は断る", () => {
  const S = { taka: { L: 1, SL: 21, C: 41, SR: 61, R: 81 }, tokyo: { LL: 1, L: 11, C: 31, R: 51, RR: 71 } };
  for (const t of ["taka", "tokyo"]) for (const f of [1, 2]) for (let r = 1; r <= THEATERS[t].rows[f]; r++) for (const [b, c] of Object.entries(seatCounts(t, f, r))) {
    const p = S[t][b] ? "" : b[0], s = S[t][b] ?? 1, at = (n) => findSeat(t, f, r, p + n);
    if (c) { assert.ok(at(s).ok && at(s + c - 1).ok, `${t}${f}-${r}${b}`); assert.equal(at(s).block, b); } else assert.equal(at(s).ok, false, `${t}${f}-${r}${b}`);
    const out = at(s + c); // 東京の50番の隣は51番（次のブロックの最初の席）
    assert.ok(!out.ok || (t === "tokyo" && b === "C" && s + c === 51 && out.block === "R" && out.i === 1), `${t}${f}-${r}${b} 外`);
  }
});
test("座った人の記事に出てくる席は、すべて座席表にある", () => {
  const T1 = "1-25 1-61 2-43 2-51 2-84 3-50 4-21 5-22 6-63 13-43 13-62 17-68 17-87 23-27 28-10 28-26 29-4 29-82 2-44 4-62 8-5 9-2 9-6 11-21 11-28 14-45 17-66 18-4 18-25 18-66 20-30 20-70 22-L2 22-24 24-R1 25-5 26-5 26-9 26-12 26-43 26-86 26-92 27-88 27-R1 28-52 28-83 29-L3 29-32 29-41 29-71 7-86 12-52 11-30 17-47 23-68 10-41 10-1 20-41 20-1 22-47 30-61 31-81 29-91 5-23";
  const T2 = "11-R2 11-R3 14-68 14-82 15-87 16-66 1-43 1-R5 2-R1 3-R1 3-R3 4-L2 4-R1 9-23 9-70 10-10 10-11 10-21 10-70 10-85 11-L1 11-2 11-5 11-44 12-1 12-44 12-50 14-62 15-46 3-1 2-L2 5-L1 6-R3 8-7 8-66 11-43 13-9 17-27 10-41 1-41 17-L1 1-L1 11-89 17-11";
  const K1 = "23-57 23-40 24-18 15-42 15-23 13-11 1-38", K2 = "8-16 9-23 9-44 13-20 8-42 7-64 6-16 11-35 6-17 8-25 15-33 11-2 14-26 12-66 10-23 12-44 2-34 10-60 16-53 1-1 3-40 13-1 4-17";
  for (const [t, f, l] of [["taka", 1, T1], ["taka", 2, T2], ["tokyo", 1, K1], ["tokyo", 2, K2]]) for (const x of l.split(" ")) { const [r, n] = x.split("-"); assert.ok(findSeat(t, f, Number(r), n).ok, `${t} ${f}階 ${x}`); }
});
test("ない席は断る", () => {
  for (const a of [["taka", 1, 32, "1"], ["taka", 1, 1, "1"], ["taka", 1, 30, "45"], ["taka", 1, 31, "25"], ["taka", 2, 17, "45"], ["tokyo", 2, 16, "40"], ["tokyo", 2, 8, "17"], ["tokyo", 2, 8, "22"], ["tokyo", 2, 9, "56"], ["tokyo", 2, 9, "61"], ["tokyo", 2, 8, "2"], ["tokyo", 1, 24, "40"], ["tokyo", 1, 5, "L1"], ["tokyo", 1, 5, "5"], ["taka", 1, 5, ""], ["taka", 1, 5, "0"], ["taka", 1, 5, "15"], ["taka", 1, NaN, "5"], ["xx", 1, 1, "1"]]) assert.equal(findSeat(...a).ok, false, a.join());
  for (const n of ["16", "23", "55", "62"]) assert.ok(findSeat("tokyo", 2, 8, n).ok);
});
test("番号の書き方のゆれと、その列にある番号の案内", () => {
  assert.deepEqual(parseNumber("Ｌ３"), { side: "L", n: 3 }); assert.deepEqual(parseNumber("r 2"), { side: "R", n: 2 }); assert.deepEqual(parseNumber(" ４５番"), { side: "", n: 45 }); assert.equal(parseNumber("<b>"), null);
  assert.equal(numbersIn("taka", 1, 1), "21〜26、41〜51、61〜66"); assert.equal(numbersIn("taka", 1, 22), "L1〜L3、1〜12、21〜32、41〜52、61〜72、81〜92、R1〜R3");
  assert.equal(numbersIn("tokyo", 2, 8), "11〜16、23〜27、31〜46、51〜55、62〜67"); assert.equal(numbersIn("tokyo", 9, 9), "");
});
test("通路側・壁側・車いすスペース", () => {
  const s = (...a) => findSeat(...a);
  assert.ok(s("taka", 2, 1, "L1").wall && !s("taka", 2, 1, "L1").aisle); assert.ok(s("taka", 2, 1, "R6").wall); assert.ok(s("taka", 2, 1, "L6").aisle && s("taka", 2, 1, "R1").aisle && s("taka", 2, 1, "1").aisle);
  assert.equal(s("taka", 1, 5, "1").aisle, false); assert.ok(s("taka", 1, 22, "1").aisle); assert.equal(s("taka", 1, 22, "5").aisle, false);
  assert.ok(s("tokyo", 1, 20, "11").wheel && s("tokyo", 1, 20, "14").wheel && s("tokyo", 1, 20, "69").wheel); assert.equal(s("tokyo", 1, 20, "15").wheel, false); assert.equal(s("tokyo", 1, 19, "11").wheel, false);
});
test("感想の件数は、出典の人数と同じ。同じ人を二重に数えない", () => {
  for (const n of NOTES) { assert.ok(n.src.length && n.src.every((x) => SOURCES[x]), n.text); assert.equal(new Set(n.src).size, n.src.length); if (n.split) assert.ok(n.src.length > 1, n.text); }
  const lab = (...a) => viewNotes(findSeat(...a)).row.map(countLabel);
  assert.deepEqual(lab("taka", 1, 22, "45"), ["声4件"]); assert.deepEqual(lab("tokyo", 1, 21, "40"), ["声1件・まとめ記事1件"]); assert.deepEqual(lab("tokyo", 1, 15, "12"), ["声2件・意見が割れています"]);
});
test("感想の範囲は実在する列とブロック。ない列は空になる", () => {
  for (const n of NOTES) for (const b of n.blocks) { let some = false; for (let r = n.rows[0]; r <= n.rows[1]; r++) { const c = seatCounts(n.t, n.f, r); assert.ok(c, n.text); if (c[b] > 0) some = true; } assert.ok(some, `${n.t}${n.f} ${n.rows} ${b}`); }
  assert.equal(viewNotes(findSeat("taka", 2, 14, "45")).row.length, 0); assert.equal(viewNotes(findSeat("tokyo", 1, 12, "40")).row.length, 0);
});
test("目的は両劇場とも中身があり、図の範囲は実在する", () => {
  for (const p of PURPOSES) for (const t of ["taka", "tokyo"]) { assert.ok(p[t].good && p[t].bad && p.why && p.kind); if (p[t].z.length) assert.match(diagram(t, { zones: p[t].z }), /class="on"/, p.id + t); }
});
test("席の図に印が出て、提案が1つ以上ある", () => {
  for (const a of [["taka", 1, 5, "45"], ["taka", 1, 16, "1"], ["taka", 2, 1, "L1"], ["tokyo", 1, 24, "15"], ["tokyo", 2, 12, "71"]]) { const s = findSeat(...a); assert.match(diagram(s.t, { seat: s }), /class="me"/); assert.ok(tips(s).length); }
  assert.equal(grade("taka", 2, 9, "C"), "A");
});
test("子どもと観る：東京には託児所がないと出し、大劇場の託児所をすすめない", () => {
  const k = PURPOSES.find((p) => p.id === "kids");
  assert.match(k.tokyo.why, /託児所はありません/); assert.doesNotMatch(k.tokyo.why, /向かい|選べます/); assert.match(k.taka.why, /チャイルドルーム/);
  for (const w of [k.why, k.taka.why, k.tokyo.why]) assert.doesNotMatch(w, /大人と同じ/);
});
