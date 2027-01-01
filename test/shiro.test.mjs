import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lastDays, jstToday, jpDate, daysLeft, leftText, THEATERS } from "../scripts/shiro.mjs";
const ev = (troupe, venue, start, end, x = {}) => ({ troupe, venue, show: "『x』", run: { start, end }, ...x });
const A = ev("月組", "宝塚大劇場", "2026-12-12", "2027-01-24"), B = ev("花組", "東京宝塚劇場", "2026-12-19", "2027-02-07");

test("日本時間の0時で日付が変わる", () => {
  assert.equal(jstToday(Date.parse("2027-01-24T14:59:59Z")), "2027-01-24");
  assert.equal(jstToday(Date.parse("2027-01-24T15:00:00Z")), "2027-01-25");
});
test("千秋楽の当日までは出し、過ぎたら次の公演に変わる", () => {
  const next = (iso) => lastDays([B, A], jstToday(Date.parse(iso)))[0]?.troupe;
  assert.equal(next("2027-01-24T23:59:00+09:00"), "月組");
  assert.equal(next("2027-01-25T00:00:00+09:00"), "花組");
  assert.equal(next("2027-02-08T00:00:00+09:00"), undefined);
});
test("ほかの会場・日程のない行は出さない", () => {
  assert.deepEqual(lastDays([ev("雪組", "宝塚バウホール", "2027-01-05", "2027-01-21"), { troupe: "月組", venue: "宝塚大劇場", run: null }, ev("星組", "宝塚大劇場", "2027-05-08", undefined)], "2027-01-01"), []);
});
test("同じ公演は1つにまとめ、終わりの日が違えば新しいお知らせを使って印を付ける", () => {
  const r = lastDays([A, ev("月組", "宝塚大劇場", "2026-12-12", "2027-01-20", { newsDate: "2026-12-20" }), ev("月組", "宝塚大劇場", "2026-12-12", "2027-01-24", { newsDate: "2026-11-01" })], "2027-01-01");
  assert.equal(r.length, 1); assert.equal(r[0].end, "2027-01-20"); assert.equal(r[0].conflict, true);
  assert.equal(lastDays([A, A], "2027-01-01")[0].conflict, false);
  assert.deepEqual(lastDays([A, ev("月組", "宝塚大劇場", "2026-12-12", "2027-01-20", { newsDate: "2026-12-20" })], "2027-01-22"), []);
});
test("同じ組・同じ劇場でも、時期が違えば別の公演", () => assert.equal(lastDays([A, ev("月組", "宝塚大劇場", "2027-08-14", "2027-09-26")], "2027-01-01").length, 2));
test("日付と残り日数", () => {
  assert.equal(jpDate("2027-01-24"), "2027年1月24日（日）");
  assert.equal(daysLeft("2027-02-07", "2027-01-24"), 14);
  assert.deepEqual([0, 1, 2].map(leftText), ["今日です", "明日です", "あと2日"]);
});
test("実際のデータを読める", () => {
  const all = ["schedule", "friends-plan"].flatMap((f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))).events);
  const r = lastDays(all, "2000-01-01");
  assert.ok(r.length > 0);
  for (const x of r) { assert.ok(THEATERS.includes(x.venue)); assert.ok(x.start <= x.end); assert.ok(x.show); }
});
test("ticket-extra.json も足すと、手で確かめた公演が抜けず、遠征ページの夜の印も出る", async () => {
  const j = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))), extra = j("ticket-extra").shows;
  const { busyNights } = await import("../scripts/ensei.mjs"), base = [...j("schedule").events, ...j("friends-plan").events];
  const r = lastDays([...base, ...extra], "2000-01-01");
  for (const e of extra.filter((x) => THEATERS.includes(x.venue))) assert.equal(r.filter((x) => x.troupe === e.troupe && x.venue === e.venue && x.start <= e.run.end && e.run.start <= x.end).length, 1, e.troupe + e.venue);
  for (const x of lastDays(base, "2000-01-01")) assert.ok(r.some((y) => y.troupe === x.troupe && y.venue === x.venue && y.end === x.end));
  for (const x of r) assert.ok(busyNights(x, "0000-01-01").nights.some((n) => n.why.includes("千秋楽の前夜")), x.troupe + x.start);
});
