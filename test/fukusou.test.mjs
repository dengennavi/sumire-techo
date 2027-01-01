import test from "node:test";
import assert from "node:assert/strict";
import { ITEMS, judge } from "../scripts/fukusou.mjs";
test("何も選ばないときは答えを出さない", () => { const r = judge([]); assert.match(r.title, /選ぶと/); assert.equal(r.change.length + r.care.length + r.ok.length, 0); });
test("ふつうの服だけなら「その服で行けます」", () => assert.equal(judge(["usual", "suit", "jacket", "denim", "tee", "mini", "sandal"]).title, "その服で行けます"));
test("公式が求めているものを先に、数を合わせて出す", () => {
  const r = judge(["hat", "lightshoe", "usual"]);
  assert.match(r.title, /替えたい・預けたいものが1つ/); assert.equal(r.care.length, 1); assert.equal(r.ok.length, 1);
  assert.match(judge(["hat", "scent"]).title, /気をつけたいことが2つ/);
});
test("公式の印は、公式の原文で確かめた3つだけ", () => assert.deepEqual(Object.keys(ITEMS).filter((k) => ITEMS[k].src === "official"), ["usual", "lightshoe", "bag"]));
test("替える・預けるは公式だけ。気をつけるはファンの声だけ", () => {
  for (const x of Object.values(ITEMS)) { if (x.kind === "change") assert.equal(x.src, "official"); if (x.kind === "care") assert.equal(x.src, "fan"); }
});
test("知らない名前が保存されていても無視する", () => assert.match(judge(["zzz"]).title, /選ぶと/));
test("前からある保存の名前が、すべて残っている", () => {
  for (const k of ["usual", "suit", "denim", "tee", "mini", "sandal", "lightshoe", "bag", "rustle", "volume", "hat", "highhair", "ornament", "kimono", "scent"]) assert.ok(Object.hasOwn(ITEMS, k), k);
});
test("「気をつける」は、声だと分かる書き方にし、命令の形にしない", () => {
  for (const x of Object.values(ITEMS).filter((x) => x.kind === "care")) { assert.match(x.text, /という声があります/); assert.doesNotMatch(x.text, /ましょう/); }
});
