import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runningNow, advice } from "../scripts/tegami.mjs";
const ev = (venue, start, end, troupe = "花組") => ({ troupe, venue, run: { start, end } });
test("宛先が公式FAQの原文と1文字も違わない", () => {
  const h = readFileSync(new URL("../tegami.html", import.meta.url), "utf8"), at = (id) => h.match(new RegExp(`id="${id}">(.*?)</p>`))[1].replace(/<br>/g, "");
  assert.equal(at("main"), "〒665-8585 宝塚市栄町1丁目1番57号 宝塚歌劇団".replace(/ /g, ""));
  assert.equal(at("tokyo"), "〒100-0006 東京都千代田区有楽町1丁目1番3号（東京宝塚ビル）東京宝塚劇場".replace(/ /g, ""));
});
test("上演中の公演だけを、劇場ごとに1つ出す", () => {
  const l = [ev("東京宝塚劇場", "2026-12-19", "2027-02-07"), ev("東京宝塚劇場", "2026-12-19", "2027-02-07"), ev("宝塚大劇場", "2027-02-20", "2027-03-28"), ev("宝塚大劇場", "2026-12-12", "2027-01-24", "月組"), { troupe: "花組" }, null];
  assert.deepEqual(runningNow(l, "花組", "2027-01-01"), [{ venue: "東京宝塚劇場", end: "2027-02-07" }]);
  assert.equal(runningNow(l, "花組", "2026-12-18").length, 0); assert.equal(runningNow(l, "花組", "2027-02-07").length, 1); assert.equal(runningNow(l, "花組", "2027-02-08").length, 0);
});
test("案内の分かれ目", () => {
  const t = { venue: "東京宝塚劇場", end: "2027-02-07" }, o = { venue: "宝塚バウホール", end: "2027-02-07" };
  assert.equal(advice([t], "2027-01-31"), "tokyo"); assert.equal(advice([t], "2027-02-01"), "soon"); assert.equal(advice([o], "2027-01-01"), "main");
  assert.equal(advice([t, o], "2027-01-01"), "both"); assert.equal(advice([], "2027-01-01"), "");
});
test("劇場名の書き方が違っても、同じ劇場は1つにまとめ、遅いほうの終わりを使う", () => {
  const l = [ev("東京国際フォーラム ホールC", "2027-02-07", "2027-02-18"), ev("東京国際フォーラム", "2027-02-07", "2027-02-19"), ev("東京建物 Brillia HALL（豊島区立芸術文化劇場）", "2027-02-09", "2027-02-18"), ev("東京建物 Brillia HALL", "2027-02-09", "2027-02-18"), ev("梅田芸術劇場メインホール", "2027-02-10", "2027-02-20"), ev("梅田芸術劇場シアター・ドラマシティ", "2027-02-10", "2027-02-20")];
  assert.deepEqual(runningNow(l, "花組", "2027-02-15").map((x) => x.end), ["2027-02-19", "2027-02-18", "2027-02-20", "2027-02-20"]);
});
test("今のデータ：1月7日の雪組は2劇場、2月15日の星組は2劇場", () => {
  const j = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))), l = [...j("schedule").events, ...j("friends-plan").events, ...j("ticket-extra").shows];
  assert.equal(runningNow(l, "雪組", "2027-01-07").length, 2); assert.equal(runningNow(l, "星組", "2027-02-15").length, 2);
});
test("トークイベントや文化祭は、公演として出さない", () => {
  const j = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))), l = [...j("schedule").events, ...j("friends-plan").events, ...j("ticket-extra").shows], v = (t, d) => runningNow(l, t, d).map((x) => x.venue);
  assert.deepEqual(v("花組", "2027-01-21"), ["東京宝塚劇場"]); assert.deepEqual(v("月組", "2027-01-12"), ["宝塚大劇場"]); assert.deepEqual(v("宙組", "2027-02-09"), ["宝塚大劇場"]);
  assert.deepEqual(runningNow([{ ...ev("宝塚バウホール", "2027-02-19", "2027-02-21"), show: "『文化祭』" }], "花組", "2027-02-20"), []);
});
