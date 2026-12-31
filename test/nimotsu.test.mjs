import test from "node:test";
import assert from "node:assert/strict";
import { LOCKERS, fitLocker } from "../scripts/nimotsu.mjs";
const H = "宝塚大劇場", T = "東京宝塚劇場", name = (...a) => fitLocker(...a)?.name;
test("そのままの向きで、入るいちばん小さいロッカー", () => {
  assert.equal(name(T, 25, 30, 40), "小"); assert.equal(name(H, 48, 32, 40), "中"); assert.equal(name(H, 70, 32, 45), "大"); assert.equal(name(T, 50, 32, 40), "大");
});
test("向きを変えると入る", () => {
  const r = fitLocker(H, 40, 30, 27); assert.equal(r.name, "小"); assert.equal(r.upright, false);
  assert.equal(fitLocker(H, 27, 40, 30).upright, true);
  assert.deepEqual([name(H, 45, 75, 32), name(T, 32, 50, 40)], ["大", "大"]);
});
test("同じ箱なら、どの向きで入れても同じロッカー", () => {
  for (const t of [H, T]) for (const [a, b, c] of [[55, 40, 25], [30, 27, 41], [60, 33, 20], [80, 20, 20]]) {
    const s = new Set([[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]].map((x) => String(name(t, ...x)))); assert.equal(s.size, 1);
  }
});
test("境目と、入らないとき", () => {
  assert.equal(fitLocker(T, 52, 34, 42).tight, true); assert.equal(fitLocker(T, 50, 32, 40).tight, false);
  assert.equal(fitLocker(T, 52.5, 34, 42), null); assert.equal(fitLocker(H, 55, 40, 25).name, "大"); assert.equal(fitLocker(T, 55, 40, 25), null); assert.equal(fitLocker(H, 78, 1, 1), null);
});
test("数字がないとき", () => { for (const v of [[0, 1, 1], [NaN, 1, 1], [-1, 5, 5]]) assert.equal(fitLocker(T, ...v), undefined); assert.equal(fitLocker("?", 1, 1, 1), undefined); });
test("公式の寸法と料金", () => {
  assert.deepEqual(LOCKERS[H].sizes.map((s) => [s.h, s.w, s.d, s.yen]), [[29, 34, 42, 100], [50, 34, 42, 200], [77, 34, 48, 300]]);
  assert.deepEqual(LOCKERS[T].sizes.map((s) => [s.h, s.w, s.d, s.yen]), [[28, 34, 42, 100], [52, 34, 42, 200]]);
});
