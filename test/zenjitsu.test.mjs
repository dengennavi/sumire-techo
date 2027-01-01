import test from "node:test";
import assert from "node:assert/strict";
import * as Z from "../scripts/zenjitsu.mjs";
const base = { buy: "web", date: "2027-01-30", theater: "宝塚大劇場" };

test("入場に要る物は、買い方で変わる", () => {
  for (const t of ["宝塚大劇場", "東京宝塚劇場", "宝塚バウホール"]) {
    assert.match(Z.need("tomo", t).what, /会員証カード/); assert.match(Z.need("tomo", t).tonight, /QRコードは出ません/);
    assert.match(Z.need("resaleT", t).what, /会員証カード/);
    assert.match(Z.need("web", t).what, /QRコード/); assert.match(Z.need("resale", t).what, /QRコード/);
    assert.doesNotMatch(Z.need("resale", t).tonight, /会員証カード/);
  }
  assert.equal(Z.need("paper", "宝塚大劇場").what, "紙のチケット");
});
test("QRは当日0時から。前の夜に出して確かめるようには書かない", () => assert.match(Z.memo(base), /QRコードは当日の0時から/));
test("ほかの劇場では、QRや会員証と決めつけない", () => {
  for (const b of ["web", "tomo", "resale", "resaleT"]) assert.doesNotMatch(Z.need(b, "そのほかの劇場").what, /QR|会員証/);
  assert.doesNotMatch(Z.memo({ ...base, theater: "そのほかの劇場" }), /上演時間|開場|5,500円|そのほかの劇場/);
});
test("空の項目は出さず、開場と上演時間は劇場に合わせる", () => {
  const m = Z.memo(base); assert.match(m, /1月30日（土）/); assert.match(m, /30分前/); assert.match(m, /約3時間/); assert.doesNotMatch(m, /undefined|席：|明日/);
  assert.match(Z.memo({ ...base, theater: "東京宝塚劇場" }), /60分前/);
  assert.match(Z.memo({ ...base, theater: "宝塚バウホール" }), /30分前[\s\S]*約2時間30分/);
});
test("カレンダー：前日19時の日本時間がUTCに直り、1行75バイト以内", () => {
  const x = Z.ics({ uid: "a", at: "2027-01-29T19:00+09:00", title: "あ,い;う".repeat(20), note: Z.memo(base), now: 0 });
  assert.match(x, /DTSTART:20270129T100000Z\r\n/); assert.ok(x.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});
test("選べる買い方すべてに答えがある", () => { for (const b of Object.keys(Z.BUY)) assert.ok(Z.need(b, "宝塚大劇場").todo); });
test("プレイガイドは、ほかの劇場の話として書く（宝塚・東京の通常公演では売っていない）", () => assert.match(Z.BUY.other, /ほかの劇場はプレイガイド/));
