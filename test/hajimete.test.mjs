import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dayPlan, cost, areaOf, titlesOf, yoshu, YOSHU, monthsOf, pickShows } from "../scripts/hajimete.mjs";
import { buildShows, openShows, isEvent } from "../scripts/next-chance.mjs";
import { mergePlanned } from "../scripts/friends-pdf-parse.mjs";
test("1日の流れ：開場は大劇場30分前・東京60分前", () => {
  assert.deepEqual(dayPlan("宝塚大劇場", "13:00"), { open: "12:30", seat: "12:55", start: "13:00", end: "16:00" });
  assert.equal(dayPlan("東京宝塚劇場", "13:30").open, "12:30"); assert.equal(dayPlan("宝塚バウホール", "15:30").end, "18:00");
  assert.equal(dayPlan("宝塚大劇場", ""), null); assert.equal(dayPlan("宝塚大劇場", "25:00"), null); assert.equal(dayPlan("宝塚大劇場", "23:00").end, "2:00");
});
test("費用：空欄・負の数・文字は0円", () => {
  assert.equal(cost({ seat: 8000, travel: "1200", food: "", goods: "-5", opera: true }), 9700); assert.equal(cost({ goods: "abc" }), 0); assert.equal(cost(), 0);
});

const json = async (f) => JSON.parse(await readFile(new URL("../data/" + f, import.meta.url), "utf8"));
const S = (troupe, show, venue, start, end) => ({ troupe, show, venue, run: { start, end } });
test("公演えらび：場所の分け方", () => {
  for (const v of ["宝塚大劇場", "宝塚バウホール", "梅田芸術劇場シアター･ドラマシティ"]) assert.equal(areaOf(v), "west");
  for (const v of ["東京宝塚劇場", "東京国際フォーラム ホールC", "東京建物 Brillia HALL（豊島区立芸術文化劇場）", "日本青年館ホール", "Kanadevia Hall"]) assert.equal(areaOf(v), "east");
  for (const v of ["博多座", "御園座", "", null]) assert.equal(areaOf(v), "other");
});
test("公演えらび：月をまたぐ公演は両方の月に出し、終わった公演は出さず、始まる日の順", () => {
  const l = [S("月組", "『C』", "宝塚大劇場", "2027-02-01", "2027-02-10"), S("月組", "『A』", "宝塚大劇場", "2027-01-05", "2027-02-01"), S("花組", "『B』", "東京宝塚劇場", "2027-01-05", "2027-01-31")];
  const t = (area, month, today) => pickShows(l, { area, month }, today).map((s) => s.show);
  assert.deepEqual(t("west", "2027-01", "2027-01-01"), ["『A』"]); assert.deepEqual(t("west", "2027-02", "2027-02-01"), ["『A』", "『C』"]);
  assert.deepEqual(t("west", "2027-02", "2027-02-02"), ["『C』"]); assert.deepEqual(t("east", "2027-02", "2027-01-01"), []); assert.deepEqual(t("west", "2027-03", "2027-01-01"), []);
  assert.deepEqual(monthsOf([S("月組", "『A』", "", "2026-12-01", "2027-02-01")], "2026-11-30"), ["2026-11", "2026-12", "2027-01", "2027-02"]); assert.deepEqual(monthsOf([], "2027-01-01"), []);
});
test("ひとこと予習：組と題名が同じときだけ。違う公演には付けない", () => {
  assert.match(yoshu("花組", "『エリザベート－愛と死の輪舞（ロンド）－』").text, /1996年/); assert.match(yoshu("雪組", "『Monte-Cristo（モンテ・クリスト） －le spectacle musical－』").text, /デュマ/);
  assert.match(yoshu("花組", "『Ave Mare（アヴェ マーレ）!』").text, /コンサート/); assert.match(yoshu("雪組", "『陽炎（かげろう）のごとく』－長州青春譜－『Buena Vista!!』").text, /長州/);
  assert.equal(yoshu("月組", "『エリザベート－愛と死の輪舞－』"), null); assert.equal(yoshu("星組", "『大奥２』"), null); assert.equal(yoshu("星組", "『新・大奥』"), null);
  assert.equal(yoshu("花組", "『エリザベート・ガラ』"), null); assert.equal(yoshu("雪組", ""), null); assert.equal(yoshu("雪組", undefined), null);
  assert.deepEqual(titlesOf("『Ave Mare!』－SEAからの輝き－"), ["Ave Mare!"]); assert.deepEqual(titlesOf("『The London Way』『Ivresse Vague』"), ["The London Way", "Ivresse Vague"]);
});
test("ひとこと予習：14作品とも、確認日の日程データの表記に1つずつ対応する", () => {
  const L = [["月組", "『天穹のアルテミス』『Belle Époque』"], ["花組", "『エリザベート－愛と死の輪舞－』"], ["雪組", "『Monte-Cristo －le spectacle musical－』"], ["雪組", "『Snowing!!』"], ["宙組", "『The London Way』『Ivresse Vague』"], ["星組", "『大奥』"], ["星組", "『I am Heathcliff』"], ["雪組", "『陽炎のごとく』－長州青春譜－『Buena Vista!!』"], ["花組", "『にぎたつの海に月出づ』"], ["花組", "『Ave Mare!』－SEAからの輝き－"], ["星組", "『あぶない刑事』『PURE LOVE!!』－清らかなる愛の軌跡－"], ["月組", "『カナリア』"], ["花組", "『わたしの幸せな結婚』『MANHATTAN FOLLIES』－Seize The Day－"], ["月組", "『泣くな道真－大宰府の詩－』『Ma Célébration!』－モン・パリ誕生100周年 新たな歴史へ－"]];
  assert.deepEqual(L.map(([t, s]) => yoshu(t, s)?.text), YOSHU.map((y) => y[2]));
});
test("公演えらび：本物の日程データでも、イベントを除いて題名を出せる", async () => {
  const now = Date.parse("2027-01-01T09:00:00+09:00"), all = openShows(buildShows(mergePlanned((await json("schedule.json")).events, (await json("friends-plan.json")).events), (await json("ticket-extra.json")).shows), now).filter((s) => !isEvent(s));
  assert.ok(all.length); for (const s of all) { assert.doesNotMatch(s.show, /トーク|文化祭/); assert.ok(titlesOf(s.show)[0]); }
});
