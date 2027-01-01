import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../scripts/miru.mjs";
const D = JSON.parse(readFileSync(new URL("../data/miru.json", import.meta.url), "utf8"));
const at = (s) => Date.parse(s + "+09:00"), all = D.works.flatMap((w) => w.items);

test("販売前・販売中・終了の境目（日本時間）", () => {
  const i = { kind: "配信", at: "2027-01-17T15:30+09:00", from: "2027-01-03T10:00+09:00", to: "2027-01-17T17:30+09:00" };
  assert.deepEqual(["2027-01-03T09:59", "2027-01-03T10:00", "2027-01-17T17:29", "2027-01-17T17:30"].map((t) => M.state(i, at(t))), ["soon", "open", "open", "ended"]);
});
test("映画館：先行抽選中・発売前・発売中・終了", () => {
  const i = { kind: "映画館", at: "2027-02-07T12:00+09:00", pre: { from: "2026-12-12T11:00+09:00", to: "2027-01-11T12:00+09:00" }, from: "2027-01-30T11:00+09:00", to: "2027-02-05T12:00+09:00" };
  assert.deepEqual(["2027-01-11T11:59", "2027-01-11T12:00", "2027-01-30T11:00", "2027-02-05T12:00", "2027-02-07T12:00"].map((t) => M.state(i, at(t))), ["pre", "soon", "open", "closed", "ended"]);
});
test("終わった回は消え、全部終わった公演も消える", () => {
  assert.ok(M.visible(D.works, at("2027-01-01T12:00")).length >= 1);
  const last = Math.max(...all.map((i) => Date.parse(i.to && i.to > i.at ? i.to : i.at)));
  assert.equal(M.visible(D.works, last).length, 0);
  for (const w of M.visible(D.works, at("2027-01-01T12:00"), "映画館")) assert.ok(w.items.every((i) => i.kind === "映画館"));
});
test("14日たつと古いと知らせ、「未発表」と言い切らない", () => {
  assert.equal(M.stale("2027-01-01", at("2027-01-14T23:59")), null); assert.equal(M.stale("2027-01-01", at("2027-01-15T00:00")), 14);
  const i = { kind: "配信", at: "2027-05-16T12:00+09:00" };
  assert.equal(M.label(i, 0, false), "発売日は未発表"); assert.equal(M.label(i, 0, true), "発売日は公式で");
});
test("ブルーレイは発売日を境に書き方が変わる", () => {
  const d = { date: "2027-01-22", price: "" };
  assert.match(M.discText(d, at("2027-01-21T23:59")), /発売予定/); assert.match(M.discText(d, at("2027-01-22T00:00")), /に発売/);
});
test("データの形：日時が読め、前後が正しく、料金がある", () => {
  assert.match(D.checked, /^\d{4}-\d\d-\d\d$/);
  for (const i of all) {
    assert.ok(["映画館", "配信"].includes(i.kind)); assert.match(i.price, /円/);
    for (const s of [i.at, i.from, i.to, i.pre?.from, i.pre?.to].filter(Boolean)) { assert.match(s, /^\d{4}-\d\d-\d\dT\d\d:\d\d\+09:00$/); assert.ok(!isNaN(Date.parse(s))); }
    if (i.from && i.to) assert.ok(i.from < i.to); if (i.from) assert.ok(i.from < i.at);
  }
});
test("映画館の電話受付：締切まで出し、過ぎたら終わりと書き、発売が終われば消す", () => {
  const tel = all.filter((i) => i.tel); assert.equal(tel.length, 3);
  for (const i of tel) { assert.equal(i.kind, "映画館"); assert.ok(i.from < i.tel && i.tel < i.to); }
  const i = tel.find((x) => x.at.startsWith("2027-01-17"));
  assert.equal(M.telText(i, at("2027-01-11T17:59")), "電話の受付は1月11日（月）18:00まで"); assert.equal(M.telText(i, at("2027-01-11T18:00")), "電話の受付は終わりました");
  assert.equal(M.telText(i, at("2027-01-15T12:00")), ""); assert.equal(M.telText({ kind: "配信", at: i.at }, 0), "");
});
