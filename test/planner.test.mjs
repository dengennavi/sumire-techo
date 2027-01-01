import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as P from "../scripts/planner.mjs";
import * as N from "../scripts/next-chance.mjs";
import { mergePlanned } from "../scripts/friends-pdf-parse.mjs";
const at = (s) => Date.parse(s + "+09:00"), json = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url)));
const run = { start: "2027-03-20", end: "2027-05-02" };
const ev = (channel, s, e, o = {}) => ({ troupe: "雪組", show: "『A』", venue: "宝塚大劇場", run, channel, apply: { start: s, end: e }, result: null, sale: null, planned: true, ...o });
const PLAN = [ev("友の会 第1抽選", "2027-01-16", "2027-01-17", { result: "2027-01-20" }), ev("友の会 第2抽選", "2027-01-22", "2027-01-23"), ev("友の会 第3抽選", "2027-01-27", "2027-01-28"), ev("一般前売", null, null, { apply: null, sale: "2027-02-27" })];
const NEWS = [ev("友の会 第1抽選", "2027-01-16T10:00+09:00", "2027-01-17T23:00+09:00", { planned: false })];
const IDP = ev("共通ID＋ 先行", "2027-02-10T10:00+09:00", "2027-02-11T23:00+09:00", { planned: false });
const R = P.roundsOf([...NEWS, IDP], PLAN, [{ troupe: "雪組", show: "『A』", venue: "宝塚大劇場", run, sale: "2027-02-27T10:00+09:00", seller: "web", resale: "listed" }]);
const r1 = R.find((r) => r.channel === "友の会 第1抽選"), app = (o = {}) => ({ ...P.toApp(r1), ...o });

test("日程：ニュースと予定の同じ回は1つ。時刻はニュース、当落日は予定から", () => {
  assert.deepEqual(R.map((r) => r.channel).sort(), ["一般前売", "共通ID＋ 先行", "友の会 第1抽選", "友の会 第2抽選", "友の会 第3抽選"].sort());
  assert.equal(r1.end, "2027-01-17T23:00+09:00"); assert.equal(r1.result, "2027-01-20"); assert.equal(r1.planned, false);
  assert.equal(R.find((r) => r.kind === "sale").start, "2027-02-27T10:00+09:00");
});
test("本物のデータ：重複なし。「外れた…」ページと同じ申込・発売が出る", () => {
  const ev = json("schedule.json").events, plan = json("friends-plan.json").events, extra = json("ticket-extra.json").shows;
  const rs = P.roundsOf(ev, plan, extra), shows = N.buildShows(mergePlanned(ev, plan), extra);
  assert.equal(new Set(rs.map((r) => r.id)).size, rs.length);
  for (const now of [at("2026-12-05T12:00"), at("2027-01-01T12:00"), at("2027-01-16T12:00")]) for (const friend of [true, false]) {
    const want = [...new Set(N.openShows(shows, now).flatMap((s) => N.nextChances(s, now, friend).chances.filter((c) => c.kind === "apply" || (c.kind === "sale" && P.endMs(c.start) >= now)).map((c) => `${s.key}|${c.channel}|${c.start}`)))].sort();
    const got = P.upcoming(rs, { member: friend ? "friends" : "idplus" }, now).map((x) => `${x.r.key}|${x.r.channel}|${x.r.start}`).sort();
    assert.deepEqual(got, want);
  }
});
test("会員の種類：友の会と共通ID＋は互いの先行を出さない。発売は全員", () => {
  const ch = (member) => P.upcoming(R, { member }, at("2027-01-01T00:00")).map((x) => x.r.kind);
  assert.deepEqual(ch("none"), ["sale"]); assert.deepEqual(ch("idplus"), ["idplus", "sale"]); assert.deepEqual(ch("friends"), ["friends", "friends", "friends", "sale"]);
  assert.equal(P.upcoming(R, { member: "friends", troupes: ["月組"] }, 0).length, 0);
});
test("受付中が先。締切を過ぎたら消える", () => {
  assert.equal(P.upcoming(R, { member: "friends" }, at("2027-01-17T22:59"))[0].open, true);
  assert.equal(P.upcoming(R, { member: "friends" }, at("2027-01-17T23:01"))[0].r.channel, "友の会 第2抽選");
});
test("ステージ：対象公演は第1=ゴールド、第2=シルバー以上、第3=全員。どのステージでも、回そのものは出す", () => {
  const rule = (n, s, venue = "宝塚大劇場") => P.lotteryRule({ kind: "friends", channel: `友の会 第${n}抽選`, venue }, s);
  assert.deepEqual(["white", "bronze", "silver", "gold", ""].map((s) => [1, 2, 3].map((n) => rule(n, s).special)), [[false, false, true], [false, false, true], [false, true, true], [true, true, true], [null, null, true]]);
  assert.deepEqual([1, 2, 3].map((n) => rule(n, "white").max), [4, 4, 6]);
  assert.equal(rule(1, "white", "Kanadevia Hall"), null);
});
test("引落しの概算：公式の例 10/12確定→11/10。15日の前後は2つ。年またぎ", () => {
  assert.deepEqual(P.debitGuess("2026-10-10"), ["2026-11-10"]);
  assert.deepEqual(P.debitGuess("2026-10-13"), ["2026-11-10", "2026-12-10"]);
  assert.deepEqual(P.debitGuess("2027-01-17T23:00+09:00"), ["2027-03-10"]);
  assert.deepEqual(P.debitGuess("2026-12-20"), ["2027-02-10"]);
});
test("次にすること：申込開始→締切→過ぎた→当落→支払い→観劇日", () => {
  const n = (o, t) => P.nextAction(app(o), at(t));
  assert.match(n({}, "2027-01-10T00:00").text, /申込開始/);
  assert.equal(n({}, "2027-01-17T12:00").text, "申込の締切");
  assert.equal(n({}, "2027-01-18T00:00").late, true);
  assert.equal(n({ state: "applied" }, "2027-01-18T00:00").at, "2027-01-20");
  const won = n({ state: "won" }, "2027-01-21T00:00"); assert.equal(won.at, null); assert.deepEqual(won.guess, ["2027-03-10"]);
  assert.equal(n({ state: "won", kind: "idplus" }, "2027-01-21T00:00").check, true);
  assert.equal(n({ state: "won", kind: "idplus", payDue: "2027-01-22" }, "2027-01-22T20:00").late, false);
  assert.equal(n({ state: "won", kind: "idplus", payDue: "2027-01-22" }, "2027-01-23T00:00").late, true);
  assert.equal(n({ state: "paid", seeAt: ["2027-03-21T11:00", "2027-04-01T13:00"] }, "2027-03-22T00:00").at, "2027-04-01T13:00");
  assert.equal(n({ state: "lost" }, "2027-01-21T00:00"), null);
});
test("並び順：過ぎたもの、期限が分からない当選、日付順、終わったもの", () => {
  const l = [app({ id: "e", state: "lost" }), app({ id: "d" }), app({ id: "c", state: "won", kind: "idplus" }), app({ id: "b", end: "2027-01-02" })];
  assert.deepEqual(P.sortRows(l, at("2027-01-10T00:00")).map((x) => x.a.id), ["b", "c", "d", "e"]);
});
test("外れたら、同じ公演の次の回を出す。友の会でない人には出さない回を混ぜない", () => {
  const a = app({ state: "lost" }), now = at("2027-01-20T12:00");
  assert.equal(P.nextRound(a, R, "friends", now).channel, "友の会 第2抽選");
  assert.equal(P.nextRound(a, R, "none", now).channel, "一般前売");
  assert.equal(P.nextRound(app(), R, "friends", now), null);
});
test("重なり：違う行の同じ観劇日だけ。落選と過去は数えない", () => {
  const a = app({ id: "1", seeAt: ["2027-04-01T11:00", "2027-04-01T15:30"] }), b = app({ id: "2", seeAt: ["2027-04-01T13:00"] }), now = at("2027-01-10T00:00");
  assert.equal(P.seeConflicts([a], now).length, 0);
  assert.equal(P.seeConflicts([a, b], now)[0].items.length, 3);
  assert.equal(P.seeConflicts([a, { ...b, state: "lost" }], now).length, 0);
  assert.equal(P.seeConflicts([a, b], at("2027-04-02T00:00")).length, 0);
  assert.equal(P.busyDays([a, b], now).length, 1); assert.equal(P.busyDays([a, { ...b, state: "applied" }], now).length, 0);
});
test("保存した行：時刻を足す。日が動いたら移して知らせる。消えたら知らせる", () => {
  const old = P.toApp(P.roundsOf([], PLAN).find((r) => r.channel === "友の会 第1抽選")), now = at("2027-01-01T00:00");
  assert.equal(P.refresh(old, R, now).end, "2027-01-17T23:00+09:00");
  const moved = P.roundsOf([], [ev("友の会 第1抽選", "2027-01-18", "2027-01-19")]), m = P.refresh({ ...old, seeAt: ["2027-04-01T11:00"] }, moved, now);
  assert.equal(m.moved, true); assert.equal(m.end, "2027-01-19"); assert.equal(m.seeAt.length, 1);
  assert.equal(P.refresh(old, [], now).unmatched, true); assert.equal(P.refresh(old, [], at("2027-02-01T00:00")).unmatched, false);
  assert.equal(P.refreshAll([old, old], R, now).length, 1);
  const c = P.customApp("x", "貸切", "2027-01-20T23:00+09:00", ""); assert.deepEqual(P.refresh(c, R, now), c);
});
test("壊れた保存でも止まらない。正しい行は往復しても同じ", () => {
  assert.deepEqual(P.cleanApps("x"), []); assert.deepEqual(P.cleanApps([null, { id: 1, title: "a" }, { id: "a", title: "b", end: "zzz" }]), []);
  const a = app({ seeAt: ["2027-04-01T11:00"], payDue: "2027-02-10", state: "won" });
  assert.deepEqual(P.cleanApps(JSON.parse(JSON.stringify([a]))), [a]);
  assert.equal(P.cleanApps([{ ...a, state: "?" }])[0].state, "plan");
});

test("友の会の席種：第1はSS席だけ。東京にS＋席は無い", () => {
  const f = (n, venue) => P.lotteryRule({ kind: "friends", channel: `友の会 第${n}抽選`, venue }, "white").seats;
  assert.match(f(1, "宝塚大劇場"), /^SS席だけ。1公演1枚/);
  assert.match(f(2, "宝塚大劇場"), /^S＋・S・A・B席.*対象公演は1枚まで/);
  assert.match(f(3, "東京宝塚劇場"), /^S・A・B席/);
  assert.doesNotMatch(f(3, "東京宝塚劇場"), /1枚まで/);
});
