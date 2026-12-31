import test from "node:test";
import assert from "node:assert/strict";
import { breakPlan, tooShort, running, MODES } from "../scripts/makuai.mjs";
test("すきまなく、休憩の長さで終わる。最後の5分は席", () => { for (let m = 15; m <= 60; m++) for (const [k] of MODES) { const r = breakPlan(m, k); assert.equal(r[0].from, 0); assert.equal(r.at(-1).to, m); assert.equal(r.at(-1).from, m - 5); r.forEach((x, i) => { assert.ok(x.to > x.from, `${m}${k}`); if (i) assert.equal(x.from, r[i - 1].to); }); } });
test("おかしな長さは受け付けない", () => { for (const m of [0, 14, 61, NaN, 22.5]) assert.throws(() => breakPlan(m)); assert.throws(() => breakPlan(30, "x")); });
test("短い休憩の注意", () => { assert.ok(tooShort(20, "reserve")); assert.ok(!tooShort(30, "reserve")); assert.ok(tooShort(15, "seat")); });
test("前の休憩の記録は使わない", () => { const t = 1e12; assert.ok(running(t, 30, t + 29 * 6e4)); assert.ok(!running(t, 30, t + 30 * 6e4)); assert.ok(!running(t, 30, t - 1)); assert.ok(!running(0, 30, t)); assert.ok(!running(null, 30, t)); });
