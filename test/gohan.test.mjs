import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { plan, giftPlan, toMin, toStr, DAYS, activeNotes, exceptOf, daysSince, guessOf, jstDay } from "../scripts/gohan.mjs";
const D = JSON.parse(fs.readFileSync(new URL("../data/gohan.json", import.meta.url), "utf8"));
const S = D.shops, ids = (a) => a.map((x) => x.shop.id);
const has = (a, ...x) => x.forEach((i) => assert.ok(ids(a).includes(i), i + " が出ない"));
const no = (a, ...x) => x.forEach((i) => assert.ok(!ids(a).includes(i), i + " が出ている"));
const all = Object.entries(DAYS).flatMap(([th, ds]) => ds.map((d) => [th, d.id]));

test("時刻の変換", () => { assert.equal(toMin("9:30"), 570); assert.equal(toStr(570), "9:30"); });
test("劇場内の店は、1回だけの日と2回公演の日で最後の注文が変わる", () => {
  const f = (day) => plan(S, "takarazuka", day).after.find((x) => x.shop.id === "fleur")?.to;
  assert.equal(f("one11"), "15:00"); assert.equal(f("one13"), "16:30"); assert.equal(f("two11"), "16:00"); assert.equal(f("two15"), undefined);
});
test("11時公演の前に、10時や11時に開く店は出ない", () => {
  for (const d of ["one11", "two11"]) { const r = plan(S, "takarazuka", d); assert.equal(r.by, "10:00"); no(r.before, "ferie", "kusunoki", "bright", "sojibo", "iroha", "renaissance"); has(r.before, "kanya", "fleur"); }
});
test("13時公演の日は、幕間で閉まる「くすのき」「ブライト」を終演後に出さない", () => {
  const r = plan(S, "takarazuka", "one13"); assert.equal(r.end, "16:00"); no(r.after, "kusunoki", "bright"); has(r.after, "fleur", "ferie", "kanya");
});
test("11時だけの日の終演後は、15時までに注文できる劇場内の店が出る", () => { const r = plan(S, "takarazuka", "one11"); has(r.after, "fleur", "ferie", "kusunoki", "bright"); });
test("2回公演の2回目の後は、劇場内の店を出さない", () => { const r = plan(S, "takarazuka", "two15"); assert.equal(r.end, "18:30"); no(r.after, "fleur", "ferie", "kusunoki", "bright"); has(r.after, "kanya", "iroha", "sojibo"); });
test("昼と夜の間に閉まる店は、夜の開店からにする", () => { const x = plan(S, "takarazuka", "one13").after.find((x) => x.shop.id === "iroha"); assert.equal(x.from, "17:00"); });
test("東京の18時公演の後は、締め切りに間に合う店だけ", () => { assert.deepEqual(ids(plan(S, "tokyo", "t1800").after), ["starbucks"]); });
test("終演後に出した店は、着いてから注文の締め切りまで15分以上ある", () => {
  for (const [th, d] of all) { const r = plan(S, th, d); for (const x of r.after) { assert.ok(toMin(x.to) - toMin(x.from) >= 15, d + x.shop.id); assert.ok(toMin(x.from) >= toMin(r.end) + 10 + x.shop.walk, d + x.shop.id); } }
});
test("開演前に出した店は、開店後に入り、食べて歩いても開演1時間前に着く", () => {
  for (const [th, d] of all) { const r = plan(S, th, d); for (const x of r.before) { assert.ok(toMin(x.from) <= toMin(x.to), d + x.shop.id); assert.ok(toMin(x.to) + x.shop.stay + x.shop.walk <= toMin(r.start) - 60, d + x.shop.id); } }
});
test("並びは劇場から近い順だけ", () => { for (const [th, d] of all) for (const l of [plan(S, th, d).before, plan(S, th, d).after]) l.forEach((x, i) => i && assert.ok(l[i - 1].shop.walk <= x.shop.walk)); });
test("目的でしぼると、当てはまる店だけになる", () => { for (const t of ["asa", "hitori", "quick", "oya", "talk", "zuka"]) for (const [th, d] of all) { const r = plan(S, th, d, t); for (const x of [...r.before, ...r.after]) assert.ok(x.shop.tags.includes(t)); } assert.equal(plan(S, "tokyo", "t1100", "asa").after.length, 0); });
test("知らない公演は受け付けない", () => { assert.throws(() => plan(S, "tokyo", "one13")); assert.throws(() => plan(S, "x", "y")); });
test("手土産：閉まる時刻で、開演前だけかを分ける", () => {
  const g = (th, d, id) => giftPlan(D.gifts, th, d).find((x) => x.shop.id === id);
  assert.equal(g("takarazuka", "two15", "review").after, false); assert.equal(g("takarazuka", "two15", "review").before, true);
  assert.equal(g("takarazuka", "one13", "review").after, true); assert.equal(g("takarazuka", "two15", "kineya").after, true);
  assert.equal(g("tokyo", "t1100", "suzukake").before, false); assert.equal(g("tokyo", "t1800", "suzukake").after, false); assert.equal(g("tokyo", "t1530", "suzukake").after, true);
  assert.equal(g("tokyo", "t1800", "otome-tokyo").known, false);
});
test("日付つきのお知らせは、過ぎたら出ない", () => { const k = S.find((x) => x.id === "kanya"); assert.equal(activeNotes(k, "2027-01-03").length, 1); assert.equal(activeNotes(k, "2027-01-04").length, 0); assert.equal(daysSince("2027-01-01", "2027-02-15"), 45); assert.equal(jstDay(Date.parse("2027-01-03T15:00:00Z")), "2027-01-04"); });
test("店の情報に抜けがなく、リンクは決めた公式だけ", () => {
  const ok = ["kageki.hankyu.co.jp", "www.hankyu-hotel.com", "kanyacoffee.hirose-f.co.jp", "c-united.co.jp", "sorio.jp", "www.sakaicoffee.jp", "www.lepetitmec.com", "timhowan.jp", "www.hibiya.tokyo-midtown.com", "www.royal-gardencafe.com", "www.suzukake.co.jp"];
  for (const x of [...S, ...D.gifts]) {
    for (const k of ["id", "th", "name", "place", "off", "why", "url", "link"]) assert.ok(x[k], x.id + k);
    const u = new URL(x.url); assert.ok(ok.includes(u.hostname), u.hostname); assert.equal(u.search, ""); if (u.hostname === "kageki.hankyu.co.jp") assert.equal(u.pathname, "/");
    for (const ws of Object.values(x.w)) for (const [a, b] of ws) { assert.match(a + b, /^\d{1,2}:\d\d\d{1,2}:\d\d$/); assert.ok(toMin(a) < toMin(b)); }
    assert.ok(x.hours.length); for (const n of x.notes) { assert.match(n.until, /^\d{4}-\d\d-\d\d$/); if (n.from) { assert.match(n.from, /^\d{4}-\d\d-\d\d$/); assert.ok(n.from <= n.until); } }
  }
  for (const id of ["fleur", "ferie", "kusunoki"]) assert.ok(guessOf(S.find((x) => x.id === id), "two"), id);
});
test("劇場の中の店は、月組・公演の合間・宙組の休演日のお知らせが、期限まで出る", () => {
  for (const id of ["fleur", "ferie", "kusunoki", "bright", "review"]) {
    const x = [...S, ...D.gifts].find((y) => y.id === id), on = (d) => activeNotes(x, d).join("");
    assert.match(on("2027-01-29"), /1月4・8・11・18日.*1月25〜29日/); assert.doesNotMatch(on("2027-01-30"), /1月4・8/);
    assert.match(on("2027-03-08"), /2月1・8・15・22・26日と3月1・8日/); assert.doesNotMatch(on("2027-03-08"), /雪組/); assert.doesNotMatch(on("2027-03-09"), /宙組/);
    assert.match(on("2027-03-09"), /3月15〜19日.*3月22・29日と4月5・12・16・19・26日/); assert.doesNotMatch(on("2027-03-20"), /3月15/); assert.match(on("2027-04-26"), /雪組/); assert.equal(on("2027-04-27"), "");
  }
});
test("貸切の日がある間だけ、時刻に断りを添える", () => {
  const r = S.find((x) => x.id === "rgc"); assert.equal(exceptOf(r, "2027-01-30"), "貸切の日を除く"); assert.equal(exceptOf(r, "2027-01-31"), "");
  assert.equal(exceptOf(S.find((x) => x.id === "kanya"), "2027-01-01"), "");
});
