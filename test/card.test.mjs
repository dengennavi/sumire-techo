import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../scripts/card.mjs";
const e = (date, title, troupe, o = {}) => ({ date, title, troupe, theater: "宝塚大劇場", seat: "1階 12列", price: "8800", memo: "ひみつ", planned: false, ...o });
const log = [e("2026-03-01", "見本A", "hana"), e("2026-03-09", "見本A", "hana"), e("2026-11-02", "見本B", "tsuki"), e("2026-12-30", "見本C", "yuki", { planned: true }), e("2025-01-05", "見本D", "sora")];
test("手帖の記録から数え、予定と別の年は入れない", () => {
  const c = C.yearCard(log, "2026");
  assert.equal(c.count, 3); assert.equal(c.troupe, "花組（2回）"); assert.equal(c.best, "見本A"); assert.equal(c.bestLabel, "いちばん通った公演（2回）");
  assert.equal(c.months[2], 2); assert.equal(c.months[10], 1); assert.equal(C.stillPlanned(log, "2027-01-01", "2026"), 1);
});
test("手で直した回数を優先し、合わない内訳は出さない", () => {
  const c = C.yearCard(log, "2026", { count: "20", best: "見本Z" });
  assert.equal(c.count, 20); assert.equal(c.months, null); assert.equal(c.troupe, ""); assert.equal(c.best, "見本Z"); assert.equal(c.bestLabel, "心に残った公演");
  assert.equal(C.yearCard(undefined, "2026", { count: "5" }).count, 5); assert.equal(C.yearCard([], "2026", { count: "-3" }).count, 0); assert.equal(C.yearCard([], "2026", { count: "5000" }).count, 999);
});
test("同じ回数の組は並べ、公演は決めつけない", () => {
  const c = C.yearCard([e("2026-01-01", "あ", "hana"), e("2026-01-02", "い", "sora")], "2026");
  assert.equal(c.troupe, "花組・宙組（1回）"); assert.equal(c.best, "");
});
test("座席・金額・メモは画像に渡らず、元の記録も変わらない", () => {
  const before = JSON.stringify(log);
  assert.ok(!/8800|12列|ひみつ/.test(JSON.stringify([C.yearCard(log, "2026"), C.oneCard({ ...log[0] })])));
  C.choices(log); assert.equal(JSON.stringify(log), before);
});
test("座席と金額らしい文字を隠す", () => {
  for (const [t, w] of [["1階12列34番で観た", "〇〇で観た"], ["８列目", "〇〇"], ["SS席", "〇〇"], ["14,000円", "〇〇"], ["1万5千円", "〇〇"], ["¥8,800", "〇〇"], ["２階席から", "〇〇から"], ["十二列", "〇〇"], ["最前列", "〇〇"], ["34番", "〇〇"]]) assert.equal(C.hideSeatPrice(t), w);
  for (const t of ["一番好き", "1番好き", "2番手", "2番目の曲", "10回目の観劇", "大階段"]) assert.equal(C.hideSeatPrice(t), t);
  assert.equal(C.oneCard({ title: "見本", note: "S席で" }).hid, true); assert.equal(C.oneCard({ title: "見本 " }).hid, false);
});
test("壊れた保存でも動く", () => {
  for (const t of [null, "", "{", "[]", "null", "1"]) assert.deepEqual(C.parseState(t), {});
  assert.deepEqual(C.choices([null, 3, { date: "x" }]), []); assert.equal(C.countOf("x", "2026"), 0);
});
test("1・2月は去年、3月からは今年", () => {
  assert.equal(C.defaultYear([], "2027-01-01"), "2026"); assert.equal(C.defaultYear([], "2027-03-01"), "2027");
  assert.deepEqual(C.allYears(log, "2027-01-01"), ["2027", "2026", "2025"]);
});

test("節目：観た記録だけを数え、予定とまだ来ていない日は入れない", () => {
  const many = Array.from({ length: 12 }, (_, i) => e(`2026-${String(i + 1).padStart(2, "0")}-05`, `見本${i + 1}`, "hana")).reverse();
  const l = [...many, e("2026-06-30", "予定のまま", "hana", { planned: true }), e("2027-05-01", "先の日", "hana")], before = JSON.stringify(l);
  assert.deepEqual(C.mileInfo(l, "2027-01-01"), { count: 12, reached: [10], next: 50, left: 38, late: 1 });
  const c = C.mileCard(l, "2027-01-01"); assert.equal(c.n, 10); assert.equal(c.title, "見本10"); assert.equal(c.date, "2026-10-05");
  assert.equal(JSON.stringify(l), before); assert.ok(!/8800|12列|ひみつ/.test(JSON.stringify(c)));
});
test("節目：回数と公演を手で直せる", () => {
  const c = (v, l = log) => C.mileCard(l, "2027-01-01", v);
  assert.equal(c().n, 0); assert.equal(c({ n: "50" }).n, 50); assert.equal(c({ n: "50" }).title, ""); assert.equal(c({ n: "2" }).title, "見本A");
  assert.equal(c({ n: 2, title: "" }).title, ""); assert.equal(c({ n: 2, title: "見本X", date: "" }).title, "見本X"); assert.equal(c({ n: 2, date: "" }).date, "");
  assert.equal(c({ n: "5000" }).n, 999); assert.equal(c({ n: "-1" }).n, 0); assert.equal(c({ n: 10, word: "S席で観た" }).hid, true);
  assert.equal(C.mileCard(undefined, "2027-01-01", null).n, 0); assert.equal(C.mileInfo("x", "2027-01-01").next, 10);
});
test("節目：手で直した分は、記録が増えても別の回に移らない", () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => e(new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), `見本${i + 1}`, "hana")), t = "2027-01-01";
  const v = C.editMile(mk(12), t, {}, "title", "直した名前"); assert.deepEqual(v, { n: 10, title: "直した名前", date: "2020-01-10" });
  const c = C.mileCard(mk(60), t, v); assert.equal(c.n, 10); assert.equal(c.title, "直した名前");
  assert.equal(C.mileCard(mk(60), t, { n: 50 }).title, "見本50");
  assert.deepEqual(C.editMile(mk(12), t, {}, "word", "あ"), { n: 10, word: "あ" }); assert.deepEqual(C.editMile([], t, {}, "title", "あ"), { title: "あ" });
});
test("節目：回数の無い保存は、ひとことだけ残す", () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => e(new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), `見本${i + 1}`, "hana")), t = "2027-01-01";
  // 5件で書く→12件で開く
  const five = C.editMile(mk(5), t, C.editMile(mk(5), t, {}, "title", "先に書いた名前"), "word", "ひとこと"); assert.equal(five.n, undefined);
  const c = C.mileCard(mk(12), t, C.openMile(five)); assert.deepEqual([c.n, c.title, c.date, c.word], [10, "見本10", "2020-01-10", "ひとこと"]);
  // 古い保存を60件で開く
  const o = C.mileCard(mk(60), t, C.openMile({ title: "古い名前", date: "2019-01-01" })); assert.deepEqual([o.n, o.title, o.date], [50, "見本50", "2020-02-19"]);
  assert.deepEqual(C.openMile({ n: "", title: "あ", word: "い" }), { word: "い" }); assert.deepEqual(C.openMile({ n: 50, title: "あ" }), { n: 50, title: "あ" });
  for (const x of [undefined, null, 3, [], {}]) assert.deepEqual(C.openMile(x), {});
});
test("節目：0件で公演名を先に書いてから回数を入れても、文字が残る", () => {
  let v = C.editMile([], "2027-01-01", {}, "title", "先に書いた名前");
  for (const n of ["1", "10"]) v = C.numMile(v, n, true);
  assert.deepEqual(v, { n: "10", title: "先に書いた名前" }); assert.equal(C.mileCard([], "2027-01-01", C.openMile(v)).title, "先に書いた名前");
  assert.deepEqual(C.numMile(v, 50, false), { n: 50, word: "" });
});
