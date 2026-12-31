import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../scripts/ensei.mjs";
test("宿：どの目的にも候補があり、料金の数字がない", () => {
  for (const [t, p] of Object.entries(M.PURPOSES)) for (const k of Object.keys(p)) assert.ok(M.pick(t, k).length, t + k);
  for (const h of Object.values(M.HOTELS).flat()) { assert.match(h.u, /^https:\/\//); assert.doesNotMatch(JSON.stringify(h), /\d円/); }
  for (const [t, l] of Object.entries(M.HOTELS)) for (const h of l) for (const k of h.for) assert.ok(M.PURPOSES[t][k], h.n);
});
test("宿：お知らせは期限を過ぎると消える", () => {
  const h = M.HOTELS["東京宝塚劇場"].find((x) => x.n.startsWith("アワーズ"));
  assert.deepEqual(["2027-04-08", "2027-04-09", "2027-05-07", "2028-09-01"].map((d) => M.notesOn(h, d).length), [3, 2, 1, 0]);
});
test("無料取消の期限と書き出し", () => {
  assert.equal(M.freeUntil("2027-03-01", 2), "2027-02-27"); assert.equal(M.freeUntil("2027-03-01", 0), "2027-03-01");
  for (const a of [["2027-02-30", 2], ["2027-03-01", -1], ["2027-03-01", 1.5], ["", 1]]) assert.equal(M.freeUntil(...a), null);
  const s = M.cancelIcs([{ id: "a", name: "宿,長い名前の宿;とても長い名前の宿とても長い名前の宿\nX", stay: "2027-03-01", limit: "2027-02-27" }], 0);
  assert.match(s, /DTSTART;VALUE=DATE:20270227\r\nDTEND;VALUE=DATE:20270228\r\n/);
  assert.ok(s.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)); assert.ok(s.replace(/\r\n /g, "").includes("宿\\,長い")); assert.ok(!/[^\r]\n/.test(s));
});
test("終演の目安", () => {
  assert.deepEqual(M.clockAdd("18:00", 180), { time: "21:00", next: false }); assert.deepEqual(M.clockAdd("21:00", 200), { time: "00:20", next: true });
  assert.equal(M.clockAdd("25:00", 1), null); assert.equal(M.clockAdd("18:00", NaN), null);
});
test("宿泊税の境目", () => {
  assert.deepEqual([9999, 10000, 14999, 15000].map((x) => M.tokyoTax(x, "2027-03-31")), [0, 100, 100, 200]);
  assert.deepEqual([12999, 13000, 13550, 20000].map((x) => M.tokyoTax(x, "2027-04-01")), [0, 390, 405, 600]);
});
test("費用：合計と、4月1日をまたぐ連泊", () => {
  assert.equal(M.tripCost({ fare: 28000, hotel: 20000, nights: 1, ticket: 11000, shows: 2, other: 5000 }).total, 75000);
  assert.equal(M.tripCost({ hotel: 20000, nights: 2, tokyo: true, stay: "2027-03-31" }).total, 40800);
  assert.equal(M.tripCost({ hotel: 20000, nights: 1, tokyo: true, stay: "" }).total, 20000); assert.equal(M.tripCost({}).total, 0); assert.equal(M.tripCost({ fare: "-5", hotel: "x" }).total, 0);
});
