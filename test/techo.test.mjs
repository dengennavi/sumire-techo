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
const { createStore, findEntry, validBackup, undatedCosts, money, entryCosts, yearCosts, yearsOf, shiftMonth, monthGrid } = await import("../scripts/techo.mjs");
const at = (s) => Date.parse(s + ":00+09:00");
const p = (date, title = "公演", x = {}) => ({ id: title, planned: true, date, title, ...x });

test("古い保存データをそのまま読み、開いただけでは書き換えない", () => {
  for (const t of ["エリザベート", "1階 12列", "14,000円", "また観たい", "昔の公演", "天穹のアルテミス"]) assert.ok(app.innerHTML.includes(t), t);
  assert.equal((app.innerHTML.match(/data-act="again"/g) ?? []).length, 3);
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
test("同じ公演をもう一度：費用は写さない", () => {
  assert.deepEqual(Object.keys(againOf({ ...old.log[0], fare: "9000", stay: "1", goods: "2", other: "3" })), ["title", "troupe", "theater"]);
});
test("費用：未入力と0円を分ける。古い記録はチケット代だけ数える", () => {
  assert.deepEqual([undefined, null, "", " ", "0", 0, "14000", "-1", "abc"].map(money), [null, null, null, null, 0, 0, 14000, null, null]);
  assert.deepEqual(entryCosts(old.log[0]), { filled: [{ name: "チケット代", yen: 14000 }], blank: 4, total: 14000 });
  assert.equal(entryCosts(old.log[2]).total, null);
  assert.equal(entryCosts({ goods: "0" }).total, 0);
  assert.match(app.innerHTML, /費用：未入力/); assert.match(app.innerHTML, /未入力4項目/);
});
test("1年の費用：項目ごとの合計と未入力の数。予定とほかの年は混ぜない", () => {
  const log = [
    { date: "2026-01-05", price: "8800", fare: "28000", stay: "0" }, { date: "2026-12-31", price: "", goods: "3000", other: "500" },
    { date: "2026-06-01", planned: true, price: "9500" }, { date: "2025-06-01", price: "99999" }, { title: "日付なし", price: "1" },
  ];
  const { done, planned } = yearCosts(log, "2026");
  assert.deepEqual([done.count, done.total, done.blank], [2, 40300, 5]);
  assert.deepEqual(done.items.map((c) => [c.yen, c.blank]), [[8800, 1], [28000, 1], [0, 1], [3000, 1], [500, 1]]);
  assert.deepEqual([planned.count, planned.total, planned.blank], [1, 9500, 4]);
  assert.deepEqual(yearCosts([], "2026").done.total, 0);
  assert.deepEqual(yearsOf(log, "2027"), ["2027", "2026", "2025"]);
});
test("月の表：曜日の並び・うるう年・年またぎ・記録と予定の数", () => {
  assert.equal(shiftMonth("2027-01", -1), "2026-12"); assert.equal(shiftMonth("2026-12", 1), "2027-01");
  const g = monthGrid("2027-01", [{ date: "2027-01-01" }, { date: "2027-01-01", planned: true }, { date: "2027-02-01" }, {}]);
  assert.equal(g.length % 7, 0); assert.equal(g.findIndex(Boolean), 5); // 2027/1/1は金曜
  assert.deepEqual(g[5], { day: 1, date: "2027-01-01", done: 1, planned: 1 });
  assert.equal(g.filter((c) => c?.done || c?.planned).length, 1);
  assert.equal(monthGrid("2028-02", []).filter(Boolean).length, 29);
  assert.equal(monthGrid("2026-02", []).length, 28);
});
// 2つの画面：同じ保存を見る store を2つ作る
const defs = () => ({ calc: {}, plan: {}, log: [], checklist: {}, customItems: [], line: null });
function screens(init) {
  const box = { k: init && JSON.stringify(init), full: false };
  const st = { getItem: () => box.k ?? null, setItem: (_, v) => { if (box.full) throw new Error("full"); box.k = v; } };
  const open = () => createStore({ key: "k", storage: () => st, defaults: defs });
  return { box, open, a: open(), b: open(), saved: () => JSON.parse(box.k) };
}
test("2つの画面：後から保存しても、先の画面の記録・試算・持ち物を消さない", () => {
  const { a, b, saved, box } = screens({ log: [{ id: "1" }], old: "残す" });
  assert.equal(box.k, '{"log":[{"id":"1"}],"old":"残す"}');
  a.change((s) => { s.log.push({ id: "2" }); });
  b.change((s) => { s.calc.ticketYen = "5000"; });
  a.change((s) => { s.customItems.push("うちわ"); });
  b.change((s) => { s.log.push({ id: "3" }); });
  assert.deepEqual([saved().log.map((x) => x.id), saved().calc, saved().customItems, saved().old], [["1", "2", "3"], { ticketYen: "5000" }, ["うちわ"], "残す"]);
  assert.equal(a.sync(), true); assert.equal(a.state.log.length, 3); assert.equal(a.sync(), false);
  a.replace({ ...defs(), log: [{ id: "9" }] });
  assert.deepEqual(saved().log, [{ id: "9" }]);
});
test("保存できないとき：知らせ、次に書けたときに一緒に入れる。初めての人の空の記録も混ざらない", () => {
  const { a, b, box, saved, open } = screens();
  box.full = true;
  a.change((s) => { s.log.push({ id: "x" }); }); a.change((s) => { s.calc.n = (s.calc.n || 0) + 5; });
  assert.equal(a.failed, true); assert.equal(a.state.log.length, 1); assert.equal(box.k, undefined); assert.equal(a.replace(defs()), false); assert.equal(a.state.log.length, 1);
  assert.equal(open().state.log.length, 0);
  box.full = false;
  b.change((s) => { s.log.push({ id: "y" }); });
  a.change((s) => { s.calc.n = (s.calc.n || 0) + 5; });
  assert.equal(a.failed, false); assert.deepEqual([saved().log.map((x) => x.id), saved().calc.n], [["y", "x"], 10]);
  const no = createStore({ key: "k", storage: () => { throw new Error("使えない"); }, defaults: defs });
  no.change((s) => { s.log.push(1); }); no.change((s) => { s.log.push(2); });
  assert.deepEqual([no.failed, no.state.log], [true, [1, 2]]);
});
test("1件だけを探す：同じid・idなし・並びのずれ・中身の変化", () => {
  const A = { id: "1", title: "A" }, B = { id: "1", title: "B" }, C = { title: "C" }, D = { id: "4", title: "D" };
  assert.deepEqual([0, 1, 2, 3].map((i) => findEntry([A, B, C, D], [A, B, C, D], i)), [0, 1, 2, 3]);
  assert.equal(findEntry([D, C, B, A], [A, B, C, D], 1), 2);
  assert.equal(findEntry([B, C, D], [A, B, C, D], 0), -1, "消えたAの代わりに、同じidのBを選ばない");
  assert.equal(findEntry([A, { ...D, fare: "1" }], [A, B, C, D], 3), 1, "idが1件だけなら、中身が変わっても同じ記録");
  assert.equal(findEntry([{ ...C, fare: "1" }], [C], 0), -1);
  assert.equal(findEntry([C, C], [C, C], 1), 1);
  assert.equal(findEntry([C], [C, C], 1), -1, "まったく同じ2件の片方が消えていたら選ばない");
  assert.equal(findEntry([], [A], 5), -1);
});
test("1年の費用：1つも入力が無い年を見分ける。日付の無い記録の費用を数える", () => {
  const log = [{ date: "2026-01-01", price: "" }, { date: "2025-01-01", price: "0" }, { price: "1" }, { date: "", fare: "2" }, { title: "費用も日付も無い" }];
  assert.equal(yearCosts(log, "2026").done.filled, false); assert.equal(yearCosts(log, "2025").done.filled, true); assert.equal(yearCosts([], "2026").done.filled, false);
  assert.equal(undatedCosts(log), 2);
  assert.equal(money("8,800"), null);
});
test("開いている間に保存が消えても、画面の記録を失わない。初めから空なら空のまま", () => {
  for (const gone of [undefined, "", "null", "[]", "{}", '{"log":null}', "こわれた"]) {
    const { a, b, box, saved } = screens({ log: [{ id: "1" }], calc: { n: "5" } });
    box.k = gone;
    assert.equal(a.sync(), false); assert.equal(a.state.log.length, 1);
    a.change((s) => { s.log.push({ id: "2" }); });
    assert.deepEqual([saved().log.map((x) => x.id), saved().calc.n], [["1", "2"], "5"], String(gone));
    assert.equal(b.sync(), true); assert.equal(b.state.log.length, 2);
  }
  // 復元で0件にしたときは、ほかの画面でも0件
  const { a, b, saved } = screens({ log: [{ id: "1" }] });
  a.replace(defs()); b.change((s) => { s.calc.n = 1; });
  assert.deepEqual([saved().log, saved().calc], [[], { n: 1 }]);
  const e = screens(); assert.equal(e.a.sync(), false); e.a.change((s) => { s.log.push({ id: "x" }); });
  e.b.change((s) => { s.log.push({ id: "y" }); }); assert.deepEqual(e.saved().log.map((x) => x.id), ["x", "y"]);
  // 前に壊れた形で復元してしまった保存でも開ける
  const z = screens({ log: null, calc: null, plan: { q: 1 } }); assert.deepEqual([z.a.state.log, z.a.state.calc, z.a.state.plan], [[], {}, { q: 1 }]);
});
test("復元の前に形を確かめる。古い正しいバックアップは通す", () => {
  assert.equal(validBackup(old), true); assert.equal(validBackup({ log: [] }), true); assert.equal(validBackup({ ...defs(), troupe: "sora" }), true);
  for (const d of [undefined, null, [], "x", {}, { log: null }, { log: {} }, { log: [null] }, { log: ["x"] }, { log: [{ date: 5 }] }, { log: [], calc: null }, { log: [], plan: [] }, { log: [], customItems: null }, { log: [], checklist: "x" }, { log: [], line: "x" }, { log: [], troupe: 1 }]) assert.equal(validBackup(d), false, JSON.stringify(d));
});
