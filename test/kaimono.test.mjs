import test from "node:test";
import assert from "node:assert/strict";
import { shipping, budget, similarity, findSame, toCsv } from "../scripts/kaimono.mjs";

test("送料：6,000円ちょうどから無料、5,999円は有料", () => {
  assert.equal(shipping(6000).pay, 6000);
  assert.equal(shipping(5999).pay, 6769);
  assert.equal(shipping(5999, "nekopos").pay, 6359);
  assert.equal(shipping(0).pay, 0);
});
test("足したほうが支払いが増えないのは、不足額が送料以下のときだけ", () => {
  assert.equal(shipping(5230).worthAdding, true); // 不足770＝宅急便770
  assert.equal(shipping(5229).worthAdding, false);
  assert.equal(shipping(5230, "nekopos").worthAdding, false);
  assert.equal(shipping(5640, "nekopos").worthAdding, true);
  assert.equal(shipping(6000).worthAdding, false);
});
test("代引手数料の境目", () => {
  assert.equal(shipping(9999, "takkyubin", true).codFee, 275);
  assert.equal(shipping(10000, "takkyubin", true).codFee, 365);
  assert.equal(shipping(30000, "takkyubin", true).codFee, 550);
  assert.equal(shipping(100000, "takkyubin", true).codFee, 915);
  assert.equal(shipping(299999, "takkyubin", true).pay, 300914);
  for (const cod of [true, false]) assert.equal(shipping(300000, "takkyubin", cod).over, true);
});
test("予算：今月買った分と予定だけを引く", () => {
  const items = [{ state: "have", date: "2026-12-05", price: 1000, qty: 2 }, { state: "have", date: "2026-11-30", price: 9999, qty: 1 }, { state: "plan", price: 500, qty: 1 }];
  assert.deepEqual(budget(3000, items, "2026-12"), { limit: 3000, bought: 2000, plan: 500, left: 500 });
  assert.equal(budget(1000, items, "2026-12").left, -1500);
});
test("重複：表記の違いは同じ、別の物は違う", () => {
  assert.equal(similarity("くりあふぁいる Ａ４", "クリアファイルA4"), 1);
  assert.equal(findSame("公演プログラム", [{ name: "公演プログラム 2026年1月" }]).length, 1);
  assert.equal(findSame("舞台写真 1番", [{ name: "マグカップ" }]).length, 0);
  assert.equal(findSame("", [{ name: "マグカップ" }]).length, 0);
});
test("CSV：カンマ・改行・引用符を囲む", () => {
  assert.equal(toCsv([["a", 'b"c', "d,e"], [1, "2\n3", null]]), '\uFEFFa,"b""c","d,e"\r\n1,"2\n3",\r\n');
});
