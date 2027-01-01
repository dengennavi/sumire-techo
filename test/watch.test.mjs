import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { watchShows, savedOf, firstIndex } from "../scripts/watch.mjs";

const at = (s) => Date.parse(s + "+09:00");
const ev = (id, troupe, venue, show, run, x = {}) => ({ id, troupe, venue, show, run, channel: "一般前売", ...x });
const A = { start: "2027-01-02", end: "2027-02-14" }, B = { start: "2027-03-01", end: "2027-03-20" };
const events = [
  ev("1", "花組", "東京宝塚劇場", "『A』", A, { channel: "友の会 第1抽選", apply: { start: "2026-10-01T10:00+09:00", end: "2026-10-02T23:00+09:00" } }),
];
const extra = [
  { troupe: "花組", venue: "東京宝塚劇場", show: "『A』", run: A, sale: "2026-12-06T10:00+09:00", seller: "web", resale: "listed", checked: "2027-01-01" },
  { troupe: "雪組", venue: "梅田芸術劇場メインホール", show: "『B』", run: B, sale: "2027-02-01T10:00+09:00", seller: "umegei", resale: "none", checked: "2027-01-01" },
];

test("発売日がお知らせに無くても、確認ずみの前売日から3日後〜千秋楽の前日を出す", () => {
  const s = watchShows(events, [], extra, at("2027-01-01T12:00")).find((x) => x.troupe === "花組");
  assert.deepEqual(s.resale, { start: "2026-12-09", end: "2027-02-13", open: true });
  assert.equal(s.has, "listed");
});
test("みんなの見張りの名前は前の版と同じ。お知らせに無い公演は null", () => {
  const l = watchShows(events, [], extra, at("2027-01-01T12:00"));
  assert.equal(l.find((x) => x.troupe === "花組").board, "花組|東京宝塚劇場|『A』");
  const y = l.find((x) => x.troupe === "雪組");
  assert.equal(y.board, null);
  assert.equal(y.keys[0], "雪組|梅田芸術劇場メインホール|『B』");
});
test("前の版の保存を読む。並び順の番号（last）は使わず、壊れた値でも止まらない", () => {
  const l = watchShows(events, [], extra, at("2027-01-01T12:00")), y = l.findIndex((x) => x.troupe === "雪組");
  const old = { last: "0", nick: "す", "雪組|梅田芸術劇場メインホール|『B』": { day: "2027-03-02", names: ["あ"] } };
  assert.equal(savedOf(old, l[y]).day, "2027-03-02");
  assert.equal(firstIndex(l, old), y);
  assert.equal(l[firstIndex(l, {})].troupe, "花組"); // 何も無ければ、今リセールの期間中の公演
  assert.equal(l[firstIndex(l, { ...old, lastKey: "花組|東京宝塚劇場|『A』" })].troupe, "花組");
  assert.deepEqual(savedOf({ "雪組|梅田芸術劇場メインホール|『B』": "x" }, l[y]), {});
});
test("今のデータ：掲示板の名前はすべて schedule.json にあり、重ならない。前の版で選べた公演の保存も全部読める", () => {
  const J = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
  const sch = J("schedule.json").events, l = watchShows(sch, J("friends-plan.json").events, J("ticket-extra.json").shows, at("2027-01-01T12:00"));
  const known = new Set(sch.filter((e) => e.troupe && e.show).map((e) => `${e.troupe}|${e.venue || ""}|${e.show}`));
  const b = l.map((s) => s.board).filter(Boolean);
  assert.ok(b.length && b.every((k) => known.has(k)));
  assert.equal(new Set(b).size, b.length);
  const live = new Set(sch.filter((e) => e.troupe && e.show && e.run?.end >= "2027-01-01").map((e) => `${e.troupe}|${e.venue || ""}|${e.show}`));
  for (const k of live) assert.equal(l.filter((s) => s.keys.includes(k)).length, 1, k);
});
