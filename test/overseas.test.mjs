import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../scripts/overseas.mjs";
const at = (s) => M.overseasSale(s)?.at.slice(0, 10), ms = Date.parse;
const html = readFileSync(new URL("../overseas.html", import.meta.url), "utf8");

test("発売日：日本の発売日の後の最初の火曜。祝日なら水曜", () => {
  for (const [a, b] of [["2027-01-09", "2027-01-12"], ["2027-01-17T10:00+09:00", "2027-01-19"], ["2027-01-11", "2027-01-12"], ["2027-01-12", "2027-01-19"], ["2027-01-13", "2027-01-19"], ["2026-11-21", "2026-11-24"], ["2027-02-20", "2027-02-24"], ["2027-11-20", "2027-11-24"]]) assert.equal(at(a), b, a);
  assert.deepEqual(M.overseasSale("2027-05-01"), { at: "2027-05-05T10:00+09:00", check: true });
  assert.equal(M.overseasSale("2027-02-20").check, false);
});
test("祝日の表がない年と、日付でない物は計算しない", () => { for (const x of ["2028-01-08", "2027-12-29", "2027-02-30", "", null, undefined]) assert.equal(M.overseasSale(x), null); });
test("締切は公演日の4日前 5:59", () => {
  assert.equal(M.deadline("2027-02-07"), "2027-02-03T05:59+09:00"); assert.equal(M.deadline("2027-03-02"), "2027-02-26T05:59+09:00");
  for (const x of ["", "2027-02-30", "2026-12-31", "0202-02-07", undefined]) assert.equal(M.deadline(x), null);
  assert.equal(new Date("2027-02-07").getUTCDay(), 0); assert.equal(new Date("2027-02-03").getUTCDay(), 3); // 本文「日曜の公演なら水曜の早朝」
});
test("控えだけで分ける。過ぎた公演は自動で消える", () => {
  const f = (t) => { const s = M.sales([], [], ms(t)); return [s.next, s.started].map((l) => l.map((r) => `${r.troupe}${r.venue[0]}${r.at.slice(5, 10)}`)); };
  assert.deepEqual(f("2027-01-01T12:00+09:00"), [["宙組宝01-12", "月組東01-19", "宙組東03-09"], ["花組東11-17", "月組宝11-24"]]);
  assert.equal(f("2027-01-12T09:59+09:00")[0].length, 3); assert.equal(f("2027-01-12T10:00+09:00")[0].length, 2);
  assert.ok(f("2027-01-20T05:59+09:00")[1].includes("月組宝11-24")); assert.ok(!f("2027-01-20T06:00+09:00")[1].includes("月組宝11-24"));
  assert.deepEqual(f("2027-05-13T00:00+09:00"), [[], []]);
});
test("データの日程を先に使い、二重に出さず、食い違いに印をつける", () => {
  const o = M.OFFICIAL.find((x) => x.sale === "2027-01-09"), now = ms("2027-01-01T00:00+09:00"), e = { ...o, show: "『The London Way』", channel: "一般前売" };
  const pick = (n, p) => { const l = M.sales(n, p, now).next.filter((r) => r.run.start === o.run.start); assert.equal(l.length, 1); return l[0]; };
  assert.equal(pick([{ ...e, sale: "2027-01-09T10:00+09:00" }], []).differ, false);
  const r = pick([{ ...e, sale: "2027-01-16" }], [e]); assert.equal(r.at.slice(0, 10), "2027-01-19"); assert.equal(r.differ, true);
});
test("控えにない公演・小さい会場・先行は出さず、控えに足せば出る", () => {
  const e = { troupe: "雪組", venue: "宝塚大劇場", show: "『題名』", channel: "一般前売", sale: "2027-02-27", run: { start: "2027-03-20", end: "2027-05-02" } };
  const s = M.sales([], [e, { ...e, venue: "宝塚バウホール" }, { ...e, troupe: "星組", channel: "友の会 先行" }, { ...e, troupe: "花組", run: null }], ms("2027-01-01"), []);
  assert.deepEqual(s, { next: [], started: [] });
  const t = M.sales([], [e], ms("2027-01-01"), [{ ...e, channel: undefined, title: "“Title”" }]).next;
  assert.deepEqual(t.map((r) => [r.title, r.at.slice(0, 10)]), [["“Title”", "2027-03-02"]]);
  assert.deepEqual(M.sales([], [], ms("2026-12-01"), [{ ...e, title: "x", sale: "2026-10-10", run: { start: "2026-11-01", end: "2026-12-20" } }]).started, []);
});
test("日付の書き方：日本時間と、ほかの地域の時刻", () => {
  const t = "2027-01-12T10:00+09:00";
  assert.equal(M.fmtAt(t), "Tue, Jan 12, 2027, 10:00 a.m."); assert.equal(M.fmtAt(t, -300), "Mon, Jan 11, 2027, 8:00 p.m.");
  assert.equal(M.fmtAt("2027-01-12T00:05+09:00"), "Tue, Jan 12, 2027, 12:05 a.m."); assert.equal(M.fmtAt("2027-01-12T12:00+09:00"), "Tue, Jan 12, 2027, 12:00 p.m.");
});
test("カレンダー：世界標準時に直り、1行75バイト以内", () => {
  const x = M.ics(M.sales([], [], ms("2027-01-01")).next[0], 0);
  assert.match(x, /DTSTART:20270112T010000Z\r\n/); assert.ok(x.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)); assert.match(x.replace(/\r\n /g, ""), /Ivresse Vague”\\, Takarazuka Grand Theater/);
});
test("ページ：英語で、断り書きがあり、公式へのリンクはトップだけ", () => {
  assert.match(html, /<html lang="en">/); assert.match(html, /has not been checked by a native English speaker/); assert.match(html, /unofficial fan page/); assert.match(html, /3D Secure/); assert.match(html, /one-time password/); assert.match(html, /valid foreign passport/);
  assert.deepEqual([...new Set([...html.matchAll(/<a [^>]*href="(https?:[^"]+)"/g)].map((m) => m[1]))], ["https://kageki.hankyu.co.jp/"]);
  assert.equal([...html.matchAll(/<dt>/g)].length, 13);
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<(\w+)[^>]*lang="ja"[^>]*>[^<]*<\/\1>/g, "").replace(/<[^>]+>/g, "");
  assert.doesNotMatch(body.replace("｜", ""), /[\u3040-\u30ff\u4e00-\u9fff]/);
});
