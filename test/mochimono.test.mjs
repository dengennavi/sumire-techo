import test from "node:test";
import assert from "node:assert/strict";
import { DAY, TRIP, SEASON, TEMP, seasonItems, tempText, jstMonth, readSaved } from "../scripts/mochimono.mjs";
const trip = TRIP.flatMap((g) => g[1]);
test("前からある保存の名前が、そのまま残っている", () => {
  assert.deepEqual(DAY.map((x) => x[0]), ["ticket", "phone", "cash", "opera", "glasses", "wear", "drink", "hanky", "umbrella"]);
  for (const k of ["book", "clothes", "medicine", "wash", "charger"]) assert.ok(trip.some((x) => x[0] === k), k);
});
test("保存の名前は重ならない", () => { const a = [...DAY, ...trip, ...SEASON].map((x) => x[0]); assert.equal(new Set(a).size, a.length); });
test("どの月も2〜4つ出る。12月と1月は同じ冬の物", () => {
  for (let m = 1; m <= 12; m++) { const n = seasonItems(m).length; assert.ok(n >= 2 && n <= 4, `${m}月 ${n}`); }
  assert.deepEqual(seasonItems(12), seasonItems(1));
  assert.ok(seasonItems("8").some((x) => x[0] === "s-towel")); assert.ok(!seasonItems(8).some((x) => x[0] === "s-warm"));
});
test("月は日本時間で決まる（年末と月末の境目）", () => {
  assert.equal(jstMonth(Date.parse("2026-12-31T14:59:59Z")), 12); assert.equal(jstMonth(Date.parse("2026-12-31T15:00:00Z")), 1);
  assert.equal(jstMonth(Date.parse("2027-02-28T15:00:00Z")), 3);
});
test("気温は12か月分あり、最高が最低より高い", () => {
  for (const t of Object.values(TEMP)) { assert.equal(t.length, 12); for (const [hi, lo] of t) assert.ok(hi > lo); }
  assert.equal(tempText(1), "東京 最高10℃・最低1℃、豊中 最高10℃・最低1℃");
});
test("古い保存は読める。こわれた保存は空にする", () => {
  assert.deepEqual(readSaved('{"ticket":true,"book":false}'), { ticket: true, book: false });
  for (const s of [null, "", "{", "[]", "3", "null"]) assert.deepEqual(readSaved(s), {});
});
