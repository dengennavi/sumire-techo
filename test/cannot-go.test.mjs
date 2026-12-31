import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../scripts/cannot-go.mjs";
import { buildShows } from "../scripts/next-chance.mjs";
import { mergePlanned } from "../scripts/friends-pdf-parse.mjs";
const at = (s) => Date.parse(s + "+09:00");
const mk = (o = {}) => buildShows([], [{ troupe: "雪組", show: "『A』", venue: "宝塚大劇場", run: { start: "2027-02-20", end: "2027-03-31" }, sale: "2027-01-23T10:00+09:00", seller: "web", resale: "listed", checked: "2026-12-31", ...o }])[0];
const q = { source: "friends", ticket: "none", perf: "2027-03-01", show: mk() };
const d = (t, o) => C.diagnose({ ...q, ...o, now: at(t) });

test("締切は前日18:00（日本時間）。直前は出せて、18:00ちょうどで終わる。月またぎ・年またぎ", () => {
  assert.equal(C.sellDeadline("2027-03-01"), "2027-02-28T18:00+09:00");
  assert.equal(C.sellDeadline("2027-01-01"), "2026-12-31T18:00+09:00");
  assert.equal(d("2027-02-28T17:59:59").status, "can");
  assert.equal(C.leftText(d("2027-02-28T17:59:30").left), "あと1分");
  assert.equal(d("2027-02-28T18:00:00").status, "closed");
});
test("締切後：前日23:59までは出品済みの分が売れる可能性、当日と翌日は言わない", () => {
  assert.equal(d("2027-02-28T23:59:59").buyOpen, true);
  const today = d("2027-03-01T00:00"); assert.equal(today.status, "closed"); assert.equal(today.buyOpen, false); assert.match(today.title, /終わりました/);
  assert.match(d("2027-03-02T00:00").title, /過ぎています/);
});
test("一般前売の3日後（日本時間0時）から。それより前は始まる日を出す", () => {
  const b = d("2027-01-25T23:59:59"); assert.equal(b.status, "later"); assert.match(b.title, /1\/26（火）/);
  assert.equal(d("2027-01-26T00:00").status, "can");
});
test("発券済み・郵送・公式Web以外は出せない", () => {
  for (const ticket of ["issued", "mail"]) assert.equal(d("2027-02-01T00:00", { ticket }).status, "no");
  assert.equal(d("2027-02-01T00:00", { source: "other" }).status, "ask");
});
test("リセールの記載なし・未確認・公演不明・読み込み失敗は、出品できると言わない", () => {
  const l = [{ show: mk({ resale: "none" }) }, { show: mk({ resale: "unknown" }) }, { show: null, miss: "load" }, { show: null, miss: "loading" }, { show: null, miss: "none" }, { show: null, miss: "skip" }];
  for (const o of l) { const r = d("2027-02-01T00:00", o); assert.equal(r.status, "check"); assert.ok(r.why); assert.equal(r.deadline, "2027-02-28T18:00+09:00"); }
  assert.match(d("2027-02-01T00:00", l[0]).why, /公式の公演ページにリセールの記載がありませんでした。12\/31（木）に確認/);
  assert.match(d("2027-02-01T00:00", l[2]).why, /読み込めませんでした/);
  // 前売日だけ分かっていて、公演ページを確認していない公演も同じ
  const [s] = buildShows([{ troupe: "雪組", show: "『B』", venue: "X", run: { start: "2027-02-20", end: "2027-03-31" }, channel: "一般前売", sale: "2027-01-23" }]);
  assert.equal(d("2027-02-01T00:00", { show: s }).status, "check");
});
test("いま間に合う公演日：18:00の前後で1日ずれる", () => {
  assert.equal(C.firstDay(at("2027-01-01T17:59")), "2027-01-02");
  assert.equal(C.firstDay(at("2027-01-01T18:00")), "2027-01-03");
  assert.equal(C.firstDay(at("2027-01-01T00:00")), "2027-01-02");
});
test("残り時間", () => {
  assert.deepEqual([30 * 60e3, 3600e3, 47.9 * 3600e3, 50 * 3600e3].map(C.leftText), ["あと30分", "あと約1時間", "あと約47時間", "あと2日"]);
});
test("カレンダー：17:30〜18:00の予定。過ぎた通知は入れない。1行75バイト以内", () => {
  const i = C.reminderIcs("2027-03-01", "x", at("2027-02-01T00:00"));
  assert.match(i, /DTSTART:20270228T083000Z\r\nDTEND:20270228T090000Z/);
  assert.deepEqual([...i.matchAll(/TRIGGER:(\S+)/g)].map((m) => m[1]), ["-PT1290M", "-PT330M", "-PT30M"]);
  assert.ok(C.reminderIcs("2027-12-31", "1".repeat(30), 0).split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
  assert.deepEqual(C.alarmTimes("2027-03-01", at("2027-02-28T12:00")), ["2027-02-28T17:00+09:00"]);
  assert.equal(C.alarmTimes("2027-03-01", at("2027-02-28T17:00")).length, 0);
});
test("本物のデータ：確認済みの公演は、初日にも千秋楽にも選べて、前日と翌日には出ない", () => {
  const j = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
  const extra = j("ticket-extra.json").shows, shows = buildShows(mergePlanned(j("schedule.json").events, j("friends-plan.json").events), extra);
  for (const x of extra) {
    const has = (day) => C.showsOn(shows, day, 0).some((s) => s.extra === x);
    assert.deepEqual([C.addDay(x.run.start, -1), x.run.start, x.run.end, C.addDay(x.run.end, 1)].map(has), [false, true, true, false], x.show + x.venue);
  }
});
test("公開ページ：下書きの名残がなく、公式へのリンクはトップだけ", () => {
  const h = readFileSync(new URL("../cannot-go.html", import.meta.url), "utf8");
  assert.doesNotMatch(h, /noindex|下書き|sumire-draft|drafts\//);
  assert.match(h, /rel="canonical" href="https:\/\/dengennavi\.github\.io\/sumire-techo\/cannot-go\.html"/);
  assert.deepEqual([...new Set(h.match(/https:\/\/[^"'\s]*hankyu[^"'\s]*/g))], ["https://kageki.hankyu.co.jp/"]);
});
test("前売のすぐ後の公演：出品が始まる日が締切より後なら、期間中とも○日からとも出さない", () => {
  const show = { extra: { resale: "listed", sale: "2027-01-09T10:00+09:00", checked: "2027-01-01" }, events: [{ sale: "2027-01-09T10:00+09:00" }], run: { start: "2027-01-10", end: "2027-01-20" } };
  const r = (perf) => C.diagnose({ source: "sale", ticket: "none", perf, show, now: at("2027-01-05T12:00") });
  assert.equal(r("2027-01-12").status, "check");
  assert.equal(r("2027-01-13").status, "later");
});
