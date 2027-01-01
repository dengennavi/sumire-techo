import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildShows, openShows, nextChances, otherVenues, begun, saleOf, resaleRows, addSales } from "../scripts/next-chance.mjs";
import { mergePlanned } from "../scripts/friends-pdf-parse.mjs";

const at = (s) => Date.parse(s + "+09:00");
const run = { start: "2027-02-13", end: "2027-03-28" };
const b = { troupe: "月組", show: "『A』", venue: "東京宝塚劇場", run };
const ap = (channel, start, end, x = {}) => ({ ...b, channel, apply: { start, end }, ...x });
const ev = [
  ap("友の会 第1抽選", "2027-01-01T10:00+09:00", "2027-01-02T23:00+09:00"),
  ap("友の会 第2抽選", "2027-01-05T10:00+09:00", "2027-01-06T23:00+09:00"),
  ap("共通ID＋ 先行", "2027-01-07T10:00+09:00", "2027-01-08T23:00+09:00"),
];
const extra = [
  { ...b, sale: "2027-01-10T10:00+09:00", seller: "web", resale: "listed" },
  { ...b, venue: "宝塚大劇場", run: { start: "2026-12-12", end: "2027-01-24" }, sale: "2026-11-21T10:00+09:00", seller: "web", resale: "listed" },
];
const shows = buildShows(ev, extra), tokyo = shows[0];
const list = (s, t, member = true) => nextChances(s, at(t), member).chances.map((c) => c.channel + (c.open ? "★" : ""));

test("会員：受付中が先頭、その後は日付順。共通ID＋は数えない", () => {
  assert.deepEqual(list(tokyo, "2027-01-02T12:00"), ["友の会 第1抽選★", "友の会 第2抽選", "一般前売", "公式リセール"]);
  assert.equal(nextChances(tokyo, at("2027-01-02T12:00"), true).others, 1);
});
test("会員でない：友の会の抽選は数えない", () => {
  assert.deepEqual(list(tokyo, "2027-01-02T12:00", false), ["共通ID＋ 先行", "一般前売", "公式リセール"]);
  assert.equal(nextChances(tokyo, at("2027-01-02T12:00"), false).others, 2);
});
test("申込の境目：開始10:00と締切23:00の前後", () => {
  assert.ok(list(tokyo, "2027-01-05T09:59").includes("友の会 第2抽選"));
  assert.ok(list(tokyo, "2027-01-05T10:00").includes("友の会 第2抽選★"));
  assert.ok(list(tokyo, "2027-01-06T23:00").includes("友の会 第2抽選★"));
  assert.ok(!list(tokyo, "2027-01-06T23:01").some((x) => x.startsWith("友の会")));
});
test("発売日：0時に消えず、10:00から発売中、その後も残る", () => {
  assert.deepEqual(list(tokyo, "2027-01-10T00:01"), ["一般前売", "公式リセール"]);
  assert.deepEqual(list(tokyo, "2027-01-10T09:59"), ["一般前売", "公式リセール"]);
  assert.deepEqual(list(tokyo, "2027-01-10T10:00"), ["一般前売★", "公式リセール"]);
  assert.deepEqual(list(tokyo, "2027-01-12T23:59"), ["一般前売★", "公式リセール"]);
  assert.deepEqual(list(tokyo, "2027-01-13T00:00"), ["一般前売★", "公式リセール★"]);
});
test("時刻のない発売日も、当日に消えない", () => {
  const [s] = buildShows([], [{ ...b, sale: "2027-01-10", resale: "unknown" }]);
  for (const t of ["2027-01-10T00:01", "2027-01-10T12:00", "2027-01-11T12:00"]) assert.deepEqual(list(s, t), ["一般前売★"]);
});
test("リセールは最終公演日の前日23:59まで。公演は最終日まで選べる", () => {
  assert.ok(list(tokyo, "2027-03-27T23:59").includes("公式リセール★"));
  assert.ok(!list(tokyo, "2027-03-28T00:00").includes("公式リセール★"));
  assert.equal(openShows([tokyo], at("2027-03-28T23:59")).length, 1);
  assert.equal(openShows([tokyo], at("2027-03-29T00:00")).length, 0);
});
test("リセール欄を確認できていない・欄がない公演は、リセールを出さない", () => {
  for (const resale of ["unknown", "none"]) assert.deepEqual(list(buildShows([], [{ ...extra[0], resale }])[0], "2027-02-01T12:00"), ["一般前売★"]);
  const [s] = buildShows([{ ...b, channel: "一般前売", sale: "2027-01-10" }]);
  assert.equal(nextChances(s, at("2027-02-01T12:00"), true).resale, "unknown");
  assert.deepEqual(list(s, "2027-02-01T12:00"), ["一般前売★"]);
});
test("予定枚数終了の公演は、前売を数えずリセールだけ", () => assert.deepEqual(list(buildShows([], [{ ...extra[0], webSoldOut: "2027-01-10" }])[0], "2027-02-01T12:00"), ["公式リセール★"]));
test("前売日が食い違うときは早い方を出して印を付ける", () => {
  assert.deepEqual(saleOf(buildShows([{ ...b, channel: "一般前売", sale: "2027-01-12" }], extra)[0]), { at: "2027-01-10T10:00+09:00", conflict: true });
  assert.deepEqual(saleOf(buildShows([{ ...b, channel: "一般前売", sale: "2027-01-10" }], extra)[0]), { at: "2027-01-10T10:00+09:00", conflict: false });
});
test("終わった公演は選べない。同じ演目の別の劇場を出す", () => {
  assert.equal(openShows(shows, at("2027-01-25T12:00")).length, 1);
  assert.deepEqual(otherVenues(shows, shows[1].key, at("2027-01-20T12:00")).map((s) => s.venue), ["東京宝塚劇場"]);
});
test("題名の副題と劇場名の表記が違っても、1つの公演にまとめる", () => {
  const r = { start: "2027-02-25", end: "2027-03-06" };
  const s = buildShows([
    { troupe: "星組", run: r, show: "『B』『C』", venue: "シアター・ドラマシティ", channel: "友の会 第1抽選", apply: { start: "2027-01-09T10:00+09:00", end: "2027-01-10T23:00+09:00" } },
    { troupe: "星組", run: r, show: "『B』－副題－『C』", venue: "シアター･ドラマシティ", channel: "友の会 抽選", apply: { start: "2027-01-09", end: "2027-01-10" }, planned: true },
    { troupe: "星組", run: r, show: "『B』－副題－『C』", venue: "シアター･ドラマシティ", channel: "一般前売", sale: "2027-01-20", planned: true },
  ]);
  assert.equal(s.length, 1);
  assert.deepEqual(list(s[0], "2027-01-05T00:00"), ["友の会 第1抽選", "一般前売"]);
});
test("同じ組・同じ初日でも、劇場が違えば別の公演", () => assert.equal(buildShows([], [{ ...extra[0], venue: "梅田芸術劇場メインホール" }, { ...extra[0], venue: "梅田芸術劇場シアター・ドラマシティ" }]).length, 2));

// ここから本物のデータ（2026-12-31 に公式の公演ページで確認した内容）
const json = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
const real = json("ticket-extra.json");
// PDFは毎月入れ替わるので、手で確認したデータだけでも足りることを確かめる
const only = buildShows([], real.shows);
const find = (l, t, v) => l.find((s) => s.show.includes(t) && s.venue.includes(v));
test("指摘1：前売日が抜けていた3公演が出る", () => {
  assert.deepEqual(list(find(only, "London", "宝塚大劇場"), "2026-12-31T22:00"), ["一般前売", "公式リセール"]);
  assert.deepEqual(list(find(only, "エリザベート", "東京"), "2026-12-31T22:00"), ["公式リセール★"]);
  assert.deepEqual(list(find(only, "Monte-Cristo", "フォーラム"), "2026-12-31T22:00"), ["公式リセール★"]);
});
test("指摘2：Brillia の一般前売が、発売日とその後も残る", () => {
  const s = find(only, "Heathcliff", "Brillia");
  assert.deepEqual(list(s, "2027-01-03T00:01"), ["一般前売", "公式リセール"]);
  assert.deepEqual(list(s, "2027-01-03T10:00"), ["一般前売★", "公式リセール"]);
  assert.deepEqual(list(s, "2027-01-05T12:00"), ["一般前売★", "公式リセール"]);
});
test("指摘3：ドラマシティ『I am Heathcliff』にリセールを出さない", () => {
  const s = find(only, "Heathcliff", "ドラマシティ");
  assert.equal(nextChances(s, at("2027-01-05T12:00"), true).resale, "none");
  assert.deepEqual(list(s, "2027-01-05T12:00"), ["一般前売★"]);
});
test("手入力データの形：確認日・出典・日付の順番", () => {
  for (const x of real.shows) {
    assert.match(x.checked, /^20\d\d-\d\d-\d\d$/);
    assert.match(x.source, /^https:\/\/kageki\.hankyu\.co\.jp\/revue\//);
    assert.ok(["listed", "none", "unknown"].includes(x.resale));
    assert.ok(x.sale.slice(0, 10) < x.run.start && x.run.start <= x.run.end, x.source);
  }
  assert.equal(new Set(only.map((s) => s.key)).size, real.shows.length);
});
test("ニュース・PDF・手入力を合わせても、公演が二重にならない", () => {
  const all = buildShows(mergePlanned(json("schedule.json").events, json("friends-plan.json").events), real.shows);
  const seen = all.map((s) => [s.troupe, s.show.match(/『[^』]*』/)[0], s.run.start].join("|"));
  assert.equal(new Set(seen).size, seen.length);
});
test("会員限定イベント：ニュースに会場がなくても、PDFの会場と合わせて締切の時刻を出す", () => {
  const e = { troupe: "宙組", show: "『トークin宝塚』", venue: null, run: null, channel: "友の会 先行", apply: { start: "2027-01-02T10:00+09:00", end: "2027-01-03T23:00+09:00" } };
  const p = { troupe: "宙組", show: "『トーク in 宝塚』宙組", venue: "宝塚ホテル", run: { start: "2027-02-09", end: "2027-02-09" }, channel: "友の会 抽選", apply: { start: "2027-01-02", end: "2027-01-03" }, planned: true };
  const [s, ...rest] = buildShows([e, p]);
  assert.equal(rest.length, 0);
  assert.deepEqual(list(s, "2027-01-03T22:59"), ["友の会 先行★"]);
  assert.deepEqual(list(s, "2027-01-03T23:01"), []);
  assert.ok(begun(s, at("2027-01-02T10:00")) && !begun(s, at("2027-01-02T09:59")));
});
test("カレンダーの公式リセール：記載ありは開始日、記載なしは出さない、未確認・データなしは言い切らない", () => {
  const ev = (venue, sale, x = {}) => ({ id: venue, troupe: "星組", show: "『A』", venue, run: { start: "2027-02-09", end: "2027-02-18" }, sale, channel: "一般前売", ...x });
  const ex = (venue, resale) => ({ ...ev(venue, "2027-01-03"), resale });
  const rows = resaleRows([ev("甲", "2027-01-03T10:00+09:00"), ev("乙", "2027-01-03"), ev("丙", "2027-01-30"), ev("丁", "2027-01-03"), ev("戊", "2027-01-03", { run: null })], [ex("甲", "listed"), ex("乙", "none"), { ...ex("丙", "unknown"), sale: "2027-01-30" }], at("2027-01-01T00:00"));
  assert.deepEqual(rows.map((r) => [r.e.venue, r.at, r.sure]), [["甲", "2027-01-06", true], ["丙", "2027-02-02", false], ["丁", "2027-01-06", false], ["戊", "2027-01-06", false]]);
  assert.deepEqual(resaleRows([ev("甲", "2027-01-03")], [ex("甲", "listed")], at("2027-02-18T00:00")), []); // 期間が終わった
  assert.deepEqual(resaleRows([ev("丁", "2027-01-03", { show: "『トークスペシャル』" })], [], at("2027-01-01T00:00")), []);
});
test("発表されたばかりの公演（前売日だけ分かる）：発売日までは「これから」、買い方とリセールは未確認。東京は別の劇場として出る", () => {
  const L = [["カナリア", "宝塚バウホール", "2027-05-01"], ["幸せな結婚", "宝塚大劇場", "2027-06-05"], ["幸せな結婚", "東京宝塚劇場", "2027-08-01"], ["あぶない刑事", "東京宝塚劇場", "2027-06-13"], ["泣くな道真", "宝塚大劇場", "2027-07-17"], ["泣くな道真", "東京宝塚劇場", "2027-09-19"]];
  const all = buildShows(mergePlanned(json("schedule.json").events, json("friends-plan.json").events), real.shows);
  for (const [t, v, sale] of L) {
    const l = all.filter((s) => s.show.includes(t) && s.venue === v); assert.equal(l.length, 1, t + v);
    if (real.shows.find((x) => x.show.includes(t) && x.venue === v).checked !== "2027-01-01") continue; // 確認し直したら中身は変わる
    for (const member of [true, false]) {
      const r = nextChances(l[0], at("2027-01-01T12:00"), member), c = r.chances.filter((x) => x.kind === "sale");
      assert.deepEqual(c.map((x) => [x.open, x.at.slice(0, 10), x.seller]), [[false, sale, null]]); assert.equal(r.resale, "unknown"); assert.ok(!r.chances.some((x) => x.kind === "resale"));
    }
  }
});

const sale = (o) => ({ id: "p", troupe: "宙組", show: "『A』－副題－", venue: "梅田芸術劇場シアター･ドラマシティ", run: { start: "2027-02-01", end: "2027-02-10" }, channel: "一般前売", sale: "2027-01-09", planned: true, url: "pdf", ...o });
const page = (o) => ({ troupe: "宙組", show: "『A』", venue: "梅田芸術劇場シアター・ドラマシティ", run: { start: "2027-02-01", end: "2027-02-10" }, sale: "2027-01-09T10:00+09:00", seller: "web", source: "https://page", ...o });
test("発売日を足す：無ければ1行ふえ、同じ公演があれば id を変えずに時刻だけ補う", () => {
  const [n, ...no] = addSales([], [page()]);
  assert.equal(no.length, 0);
  assert.deepEqual([n.sale, n.channel, n.url, n.planned], ["2027-01-09T10:00+09:00", "一般前売", "https://page", undefined]);
  const l = addSales([sale()], [page()]);
  assert.deepEqual(l.map((e) => [e.id, e.sale, e.planned, e.url]), [["p", "2027-01-09T10:00+09:00", false, "https://page"]]);
  // 時刻が無ければ「予定」のまま。ニュースの行は出典もそのまま
  assert.deepEqual(addSales([sale()], [page({ sale: "2027-01-09" })]).map((e) => [e.id, e.sale, e.planned]), [["p", "2027-01-09", true]]);
  assert.deepEqual(addSales([sale({ id: "/news/a", planned: undefined, url: "news" }), sale()], [page()]).map((e) => [e.id, e.sale, e.url]), [["/news/a", "2027-01-09T10:00+09:00", "news"]]);
  assert.equal(addSales([], [page(), page()]).length, 1);
  assert.equal(addSales([sale()], [page({ venue: "梅田芸術劇場メインホール" })]).length, 2); // 劇場が違えば別
  assert.equal(addSales([sale()], [page({ sale: null })]).length, 1);
});
test("発売日が食い違うときは、早い方の1行だけにして印を付ける", () => {
  assert.deepEqual(addSales([sale()], [page({ sale: "2027-01-10T10:00+09:00" })]).map((e) => [e.sale, e.conflict]), [["2027-01-09", true]]);
  assert.deepEqual(addSales([sale()], [page({ sale: "2027-01-08T10:00+09:00" })]).map((e) => [e.sale, e.conflict]), [["2027-01-08T10:00+09:00", true]]);
});
test("本物のデータ：手で確かめた発売日が全部1回ずつ入り、リセールの行は hazure.html と同じ", () => {
  const base = mergePlanned(json("schedule.json").events, json("friends-plan.json").events), all = addSales(base, real.shows), now = at("2027-01-01T09:00");
  for (const x of real.shows) assert.equal(all.filter((e) => e.sale?.slice(0, 10) === x.sale.slice(0, 10) && e.troupe === x.troupe && e.run?.start === x.run.start).length, 1, x.source);
  const ids = new Set(all.map((e) => e.id));
  assert.equal(ids.size, all.length);
  const rows = resaleRows(all, real.shows, now), hazure = openShows(buildShows(base, real.shows), now).map((s) => [s.key, nextChances(s, now, true).chances.find((c) => c.kind === "resale")?.start]).filter((x) => x[1]);
  assert.deepEqual(rows.filter((r) => r.sure).map((r) => [r.key, r.at]).sort(), hazure.sort());
});
