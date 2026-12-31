// app.js の観劇手帖：次の観劇まであと何日・同じ公演をもう一度・古い保存データ。画面は仮の部品を渡して試す
import { test } from "node:test";
import assert from "node:assert/strict";

// 2027-01-01 時点の形で保存された記録（theater・memo が無い、もっと簡単な記録も混ぜる）
const old = { troupe: "hana", calc: { tomoJoin: true, ticketYen: "14000" }, plan: { ticketYen: "9000" }, checklist: { "2026-12-20": { 財布: true } }, customItems: ["うちわ"], line: { added: true, nickname: "さき" },
  log: [
    { id: "a1", planned: false, date: "2026-12-20", title: "エリザベート", troupe: "hana", theater: "東京宝塚劇場", seat: "1階 12列", price: "14000", memo: "また観たい" },
    { id: "b2", planned: true, date: "2099-02-13", title: "天穹のアルテミス", troupe: "tsuki", theater: "東京宝塚劇場", seat: "", price: "", memo: "" },
    { id: "c3", date: "2025-05-05", title: "昔の公演" },
  ] };
const saved = JSON.stringify(old), store = { "sumire-techo-v1": saved };
const part = () => { const e = { innerHTML: "", dataset: {}, content: "", addEventListener() {}, setAttribute() {}, removeAttribute() {}, querySelector: () => part(), querySelectorAll: () => [] }; return e; };
const app = part();
Object.assign(app, { cloneNode: () => app, replaceWith() {} });
Object.assign(globalThis, {
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
  document: { documentElement: part(), hidden: false, addEventListener() {}, querySelectorAll: () => [], querySelector: (s) => (s === "#app" ? app : part()) },
  location: { hash: "#log", protocol: "file:" }, getComputedStyle: () => ({ getPropertyValue: () => "#000" }), scrollTo() {}, addEventListener() {},
});
globalThis.window = globalThis;
const { todayStr, nextPlan, nextPlanHtml, againOf } = await import("../app.js");
const at = (s) => Date.parse(s + ":00+09:00");
const p = (date, title = "公演", x = {}) => ({ id: title, planned: true, date, title, ...x });

test("古い保存データをそのまま読み、開いただけでは書き換えない", () => {
  for (const t of ["エリザベート", "1階 12列", "14,000円", "また観たい", "昔の公演", "天穹のアルテミス"]) assert.ok(app.innerHTML.includes(t), t);
  assert.equal((app.innerHTML.match(/data-again=/g) ?? []).length, 3);
  assert.equal(store["sumire-techo-v1"], saved);
});
test("今日は日本時間で決める", () => {
  assert.equal(todayStr(at("2027-01-01T00:00")), "2027-01-01");
  assert.equal(todayStr(at("2027-01-01T23:59")), "2027-01-01");
  assert.equal(todayStr(at("2027-01-02T00:00")), "2027-01-02");
});
test("先の予定のうち、いちばん近いもの。過ぎた予定・記録・壊れた日付は数えない", () => {
  const log = [p("2027-02-13", "先"), p("2027-01-04", "近い"), p("2026-12-31", "過ぎた"), { ...p("2027-01-02", "観た"), planned: false }, p("", "空"), p("2027-99-99", "変"), { planned: true }];
  const n = nextPlan(log, "2027-01-01");
  assert.deepEqual([n.plan.title, n.days, n.more], ["近い", 3, 0]);
  assert.equal(nextPlan([p("2028-03-01")], "2028-02-28").days, 2);
});
test("当日は「今日」、翌日になったら消える。同じ日のほかの予定も知らせる", () => {
  const log = [p("2027-01-01", "昼"), p("2027-01-01", "夜")];
  const h = nextPlanHtml(log, "2027-01-01");
  assert.match(h, /今日/); assert.doesNotMatch(h, /あと/); assert.match(h, /同じ日にほか1件/); assert.match(h, /2027\/1\/1・金/);
  assert.equal(nextPlanHtml(log, "2027-01-02"), "");
});
test("予定がなければ何も出さない。公演名の記号は画面用に直す", () => {
  assert.equal(nextPlanHtml([], "2027-01-01"), "");
  assert.equal(nextPlanHtml([{ date: "2027-02-01", title: "記録", planned: false }], "2027-01-01"), "");
  assert.match(nextPlanHtml([p("2027-01-02", "<img>")], "2027-01-01"), /&lt;img&gt;/);
});
test("同じ公演をもう一度：公演名・組・劇場だけを写す", () => {
  assert.deepEqual(againOf(old.log[0]), { title: "エリザベート", troupe: "hana", theater: "東京宝塚劇場" });
  assert.deepEqual(againOf(old.log[2]), { title: "昔の公演", troupe: "", theater: "" });
});
