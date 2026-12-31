import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../scripts/support.mjs";

test("車いす：ふつうの日は前日", () => assert.equal(S.wheelchairBy("2027-02-06"), "2027-02-05"));
test("車いす：火曜に観るなら、月曜を飛ばして日曜", () => assert.equal(S.wheelchairBy("2027-02-02"), "2027-01-31"));
test("車いす：祝日は早い側に倒す（2/11木・祝の翌日、3/21日・祝と3/22月・振替の翌日）", () => {
  assert.equal(S.wheelchairBy("2027-02-12"), "2027-02-10");
  assert.equal(S.wheelchairBy("2027-03-23"), "2027-03-20");
});
test("車いす：大型連休の後は連休の前まで戻る", () => assert.equal(S.wheelchairBy("2027-05-06"), "2027-05-02"));
test("車いす：年末年始は12/28より前（12/28は月曜）", () => {
  assert.equal(S.wheelchairBy("2027-01-05"), "2026-12-27");
  assert.equal(S.wheelchairBy("2027-01-02"), "2026-12-27");
  assert.equal(S.wheelchairBy("2027-12-30"), "2027-12-28");
});
test("目安は必ず観る日より前で、休みかもしれない日にはならない（2027年の全日）", () => {
  for (let d = "2027-01-01"; d <= "2027-12-31"; d = S.addDays(d, 1)) {
    const w = S.wheelchairBy(d), c = S.childRoom(d);
    assert.ok(w < d && !S.mayBeClosed(w), d);
    assert.ok(c.by <= c.last && c.open < c.by && !S.mayBeClosed(c.by), d);
  }
});
test("託児：30日前から5日前まで。5日前が月曜なら日曜を目安に", () => {
  assert.deepEqual(S.childRoom("2027-02-07"), { open: "2027-01-08", last: "2027-02-02", by: "2027-02-02" });
  assert.deepEqual(S.childRoom("2027-02-06"), { open: "2027-01-07", last: "2027-02-01", by: "2027-01-31" });
});
test("祝日の表がない年は日付を出さない", () => { assert.equal(S.wheelchairBy("2028-02-05"), null); assert.equal(S.childRoom("2028-02-05"), null); });
test("今日の日付は日本時間", () => { assert.equal(S.jstToday(Date.parse("2027-01-31T14:59:59Z")), "2027-01-31"); assert.equal(S.jstToday(Date.parse("2027-01-31T15:00:00Z")), "2027-02-01"); });
test("受付の段階", () => {
  assert.deepEqual(["2027-01-30", "2027-01-31", "2027-02-01"].map((t) => S.wheelchairState("2027-01-31", t)), ["ok", "today", "late"]);
  const c = S.childRoom("2027-02-06");
  assert.deepEqual(["2027-01-06", "2027-01-07", "2027-01-31", "2027-02-01", "2027-02-02"].map((t) => S.childState(c, t)), ["before", "open", "today", "today", "closed"]);
});
test("ページの電話番号：表示とリンク先が同じで、公式で確かめた3つだけ", () => {
  const h = readFileSync(new URL("../support.html", import.meta.url), "utf8");
  const tel = [...h.matchAll(/href="tel:(\d+)">([\d-]+)</g)];
  assert.ok(tel.length >= 3);
  for (const [, a, b] of tel) assert.equal(a, b.replaceAll("-", ""));
  assert.deepEqual([...new Set(tel.map((x) => x[2]))].sort(), ["0570-00-5100", "0570-00-8739", "0797-85-6750"]);
});
