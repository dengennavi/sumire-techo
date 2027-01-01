import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../scripts/ensei.mjs";
test("宿：どの目的にも候補があり、料金の数字がない", () => {
  for (const [t, p] of Object.entries(M.PURPOSES)) for (const k of Object.keys(p)) assert.ok(M.pick(t, k).length, t + k);
  for (const h of Object.values(M.HOTELS).flat()) { assert.match(h.u, /^https:\/\//); assert.doesNotMatch(JSON.stringify(h), /\d円/); }
  for (const [t, l] of Object.entries(M.HOTELS)) for (const h of l) for (const k of h.for) assert.ok(M.PURPOSES[t][k], h.n);
});
test("宿：お知らせは期限を過ぎると消える", () => {
  const h = M.HOTELS["東京宝塚劇場"].find((x) => x.n.startsWith("アワーズ"));
  assert.deepEqual(["2027-04-08", "2027-04-09", "2027-05-07", "2028-09-01"].map((d) => M.notesOn(h, d).length), [3, 2, 1, 0]);
});
test("無料取消の期限と書き出し", () => {
  assert.equal(M.freeUntil("2027-03-01", 2), "2027-02-27"); assert.equal(M.freeUntil("2027-03-01", 0), "2027-03-01");
  for (const a of [["2027-02-30", 2], ["2027-03-01", -1], ["2027-03-01", 1.5], ["", 1]]) assert.equal(M.freeUntil(...a), null);
  const s = M.cancelIcs([{ id: "a", name: "宿,長い名前の宿;とても長い名前の宿とても長い名前の宿\nX", stay: "2027-03-01", limit: "2027-02-27" }], 0);
  assert.match(s, /DTSTART;VALUE=DATE:20270227\r\nDTEND;VALUE=DATE:20270228\r\n/);
  assert.ok(s.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)); assert.ok(s.replace(/\r\n /g, "").includes("宿\\,長い")); assert.ok(!/[^\r]\n/.test(s));
});
test("終演の目安", () => {
  assert.deepEqual(M.clockAdd("18:00", 180), { time: "21:00", next: false }); assert.deepEqual(M.clockAdd("21:00", 200), { time: "00:20", next: true });
  assert.equal(M.clockAdd("25:00", 1), null); assert.equal(M.clockAdd("18:00", NaN), null);
});
test("宿泊税の境目", () => {
  assert.deepEqual([9999, 10000, 14999, 15000].map((x) => M.tokyoTax(x, "2027-03-31")), [0, 100, 100, 200]);
  assert.deepEqual([12999, 13000, 13550, 20000].map((x) => M.tokyoTax(x, "2027-04-01")), [0, 390, 405, 600]);
});
test("費用：合計と、4月1日をまたぐ連泊", () => {
  assert.equal(M.tripCost({ fare: 28000, hotel: 20000, nights: 1, ticket: 11000, shows: 2, other: 5000 }).total, 75000);
  assert.equal(M.tripCost({ hotel: 20000, nights: 2, tokyo: true, stay: "2027-03-31" }).total, 40800);
  assert.equal(M.tripCost({ hotel: 20000, nights: 1, tokyo: true, stay: "" }).total, 20000); assert.equal(M.tripCost({}).total, 0); assert.equal(M.tripCost({ fare: "-5", hotel: "x" }).total, 0);
});

test("あと何回：境目と、出せないとき", () => {
  assert.deepEqual(M.tripsLeft("150000", 75000), { trips: 2, left: 0, short: 0 }); assert.deepEqual(M.tripsLeft("149999", 75000), { trips: 1, left: 74999, short: 0 });
  assert.deepEqual(M.tripsLeft("0", 75000), { trips: 0, left: 0, short: 75000 });
  for (const a of [["", 75000], ["-1", 75000], ["100", 0], [undefined, 1], ["x", 1]]) assert.equal(M.tripsLeft(...a), null);
});
test("高くなりそうな夜：理由と、早めに見たい夜", () => {
  const { nights, unknown } = M.busyNights({ start: "2027-02-13", end: "2027-03-28" }, "2027-01-01"), on = (d) => nights.find((x) => x.date === d);
  assert.deepEqual(on("2027-03-27"), { date: "2027-03-27", why: ["千秋楽の前夜", "土曜"], hot: true });
  assert.deepEqual(on("2027-02-12"), { date: "2027-02-12", why: ["初日の前夜"], hot: false });
  assert.deepEqual(on("2027-02-22").why, ["祝日の前夜"]); assert.deepEqual(on("2027-03-21").why, ["祝日の前夜"]);
  assert.equal(on("2027-02-18"), undefined); assert.equal(on("2027-03-28"), undefined); assert.deepEqual(unknown, []);
  assert.ok(M.busyNights({ start: "2027-02-13", end: "2027-03-28" }, "2027-03-10").nights.every((x) => x.date >= "2027-03-10"));
});
test("高くなりそうな夜：祝日を確かめていない年は判定なし", () => {
  assert.equal(M.isHoliday("2028-01-01"), null); assert.equal(M.isHoliday("2027-01-02"), false);
  const { nights, unknown } = M.busyNights({ start: "2027-12-25", end: "2028-02-06" }, "2027-01-01");
  assert.deepEqual(unknown, ["2028"]); assert.ok(nights.every((x) => !x.why.includes("祝日の前夜")));
});
test("高くなりそうな夜：今の公演データで印が出る", async () => {
  const { lastDays } = await import("../scripts/shiro.mjs"), { readFile } = await import("node:fs/promises");
  const ev = (await Promise.all(["schedule", "friends-plan"].map(async (f) => JSON.parse(await readFile(new URL(`../data/${f}.json`, import.meta.url))).events))).flat();
  for (const r of lastDays(ev, "0000-01-01")) assert.ok(M.busyNights(r, "0000-01-01").nights.some((x) => x.why.includes("千秋楽の前夜")), r.troupe + r.start);
});
test("1泊2日の例：開場は劇場で違い、時刻がないと出さない", () => {
  const t = (...a) => M.modelTrip(...a).day1.slice(1, 4).map((x) => x[0]);
  assert.deepEqual(t("宝塚大劇場", "13:00"), ["12:30", "13:00", "16:00ごろ"]); assert.deepEqual(t("東京宝塚劇場", "18:00"), ["17:00", "18:00", "21:00ごろ"]);
  for (const a of [["宝塚大劇場", ""], ["宝塚大劇場", "02:00"], ["東京宝塚劇場", "23:00"], ["どこか", "13:00"]]) assert.equal(M.modelTrip(...a), null);
});
test("画面：同じidが2つない（泊数の欄がこわれない）", async () => {
  const { readFile } = await import("node:fs/promises"), h = await readFile(new URL("../ensei.html", import.meta.url), "utf8");
  const ids = [...h.split("<script")[0].matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length);
});
test("殿堂：閉まる時刻を出し、15:30公演の人には観る前をすすめる", () => {
  const t = (s) => M.modelTrip("宝塚大劇場", s).day2[1][1];
  for (const s of ["11:00", "13:00", "15:30"]) assert.match(t(s), /17時まで（11時公演だけの日は15時30分まで）。入館券は閉まる15分前まで/);
  assert.match(t("15:30"), /1日目の、観る前に$/); for (const s of ["11:00", "13:00"]) assert.match(t(s), /1日目に$/);
});
