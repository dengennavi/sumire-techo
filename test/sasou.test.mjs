import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as S from "../scripts/sasou.mjs";
import { buildShows } from "../scripts/next-chance.mjs";
const now = Date.parse("2027-01-01T12:00:00+09:00");
const ev = (o) => ({ troupe: "宙組", venue: "宝塚大劇場", show: "『あ』『い』", run: { start: "2027-01-30", end: "2027-03-14" }, channel: "一般前売", sale: "2027-01-09", ...o });
const one = (o, extra) => S.stageShows(buildShows([ev(o)], extra), now)[0];
const measure = (t, size) => [...t].reduce((a, c) => a + (c.charCodeAt(0) < 0x250 ? 0.68 : 1.02) * size, 0);
const box = { width: 820, height: 410, measure };
const inside = (r) => r.height <= 410 && r.rows.every((x) => measure(x.t, x.size) <= 820);

test("終わった公演・トークイベント・組以外は出ない", () => {
  const l = [ev(), ev({ show: "『トークスペシャル』", venue: "ホテル" }), ev({ troupe: "宝塚音楽学校" }), ev({ venue: "別", run: { start: "2026-10-01", end: "2026-12-31" } })];
  assert.equal(S.stageShows(buildShows(l), now).length, 1);
});
test("文：期間・前売・公式トップだけのリンク", () => {
  const t = S.inviteText(one(), now, "", "2027-02-06");
  assert.match(t, /2027年1月30日（土）〜3月14日（日）/); assert.match(t, /1月9日（土）からの予定/); assert.match(t, /行きたい日：2月6日（土）/); assert.match(t, /約3時間/);
  assert.deepEqual(t.match(/https?:\S+/g), [S.OFFICIAL]);
  const u = S.inviteText(one({ venue: "日本青年館ホール" }), now); assert.doesNotMatch(u, /時間：|行きたい日|undefined|null|false/);
});
test("文：年をまたぐ期間と、予定枚数終了", () => {
  assert.match(S.inviteText(one({ run: { start: "2026-12-12", end: "2027-01-24" } }), now), /2026年12月12日（土）〜2027年1月24日（日）/);
  assert.match(S.inviteText(one({}, [{ ...ev(), webSoldOut: "2027-01-01" }]), now), /予定枚数終了/);
});
test("行きたい日：期間の外と過ぎた日", () => {
  const s = one({ run: { start: "2026-12-12", end: "2027-01-24" } });
  assert.match(S.dateProblem(s, "2027-01-25", now), /期間の外/); assert.match(S.dateProblem(s, "2026-12-31", now), /過ぎて/); assert.equal(S.dateProblem(s, "2027-01-01", now), ""); assert.equal(S.dateProblem(s, "", now), "");
});
test("題名と副題を分ける", () => {
  assert.deepEqual(S.titles("『エリザベート－愛と死の輪舞－』"), [{ main: "エリザベート", sub: "－愛と死の輪舞－" }]);
  assert.deepEqual(S.titles("『陽炎のごとく』－長州青春譜－『Buena Vista!!』"), [{ main: "陽炎のごとく", sub: "－長州青春譜－" }, { main: "Buena Vista!!", sub: "" }]);
  assert.equal(S.titles("名前だけ")[0].main, "名前だけ");
});
test("折り返し：英単語を切らず、文字も失わない", () => {
  assert.deepEqual(S.wrap("Belle Époque", 8, (s) => s.length), ["Belle", "Époque"]);
  assert.equal(S.wrap("あいうえお、かきくけこ", 5, (s) => s.length).join(""), "あいうえお、かきくけこ");
  assert.ok(S.wrap("あいうえお、かきくけこ", 5, (s) => s.length).every((l) => l.length <= 5 && !l.startsWith("、")));
});
test("いまの全公演と、とても長い題名が枠に収まる", () => {
  const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
  const all = [...read("schedule.json").events, ...read("friends-plan.json").events, ...read("ticket-extra.json").shows].map((e) => e.show).filter(Boolean);
  for (const t of [...all, "『" + "長い題名".repeat(8) + "』－" + "副題".repeat(8) + "－『" + "Extraordinary ".repeat(4) + "』"]) assert.ok(inside(S.layoutTitle(t, box)), t);
});
