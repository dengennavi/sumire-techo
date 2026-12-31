import test from "node:test";
import assert from "node:assert/strict";
import { dayPlan, cost } from "../scripts/hajimete.mjs";
test("1日の流れ：開場は大劇場30分前・東京60分前", () => {
  assert.deepEqual(dayPlan("宝塚大劇場", "13:00"), { open: "12:30", seat: "12:55", start: "13:00", end: "16:00" });
  assert.equal(dayPlan("東京宝塚劇場", "13:30").open, "12:30"); assert.equal(dayPlan("宝塚バウホール", "15:30").end, "18:00");
  assert.equal(dayPlan("宝塚大劇場", ""), null); assert.equal(dayPlan("宝塚大劇場", "25:00"), null); assert.equal(dayPlan("宝塚大劇場", "23:00").end, "2:00");
});
test("費用：空欄・負の数・文字は0円", () => {
  assert.equal(cost({ seat: 8000, travel: "1200", food: "", goods: "-5", opera: true }), 9700); assert.equal(cost({ goods: "abc" }), 0); assert.equal(cost(), 0);
});
