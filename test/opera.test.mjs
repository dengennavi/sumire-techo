import test from "node:test";
import assert from "node:assert/strict";
import { choose, isOld, MODELS, CHECKED } from "../scripts/opera.mjs";

test("席ごとに答えは1つ：1階と未定は8倍、2階は10倍", () => {
  assert.deepEqual(["1f-front", "1f-back", "2f", "any"].map((seat) => choose({ seat }).mag), [8, 8, 10, 8]);
  assert.throws(() => choose({ seat: "" }));
});
test("揺れが心配なら、どの席でも8倍", () => {
  for (const seat of ["1f-front", "1f-back", "2f", "any"]) assert.equal(choose({ seat, shaky: true }).mag, 8);
});
test("機種の例は、答えと同じ倍率だけ。眼鏡なら15mm以上だけ。必ず1つはある", () => {
  for (const seat of ["1f-front", "1f-back", "2f", "any"]) for (const shaky of [true, false]) for (const glasses of [true, false]) {
    const r = choose({ seat, shaky, glasses });
    assert.ok(r.picks.length > 0);
    for (const m of r.picks) { assert.equal(m.mag, r.mag); if (glasses) assert.ok(m.eye >= 15); }
  }
});
test("90日を過ぎたら値段が古いと知らせる", () => {
  assert.equal(isOld("2027-01-01", Date.parse("2027-04-01T00:00:00+09:00")), false);
  assert.equal(isOld("2027-01-01", Date.parse("2027-04-02T00:00:00+09:00")), true);
});
test("明るさは（口径÷倍率）の2乗と、1割以内で合う", () => {
  assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  for (const m of MODELS) { const d = +m.name.match(/[×x](\d+)/)[1]; assert.ok(Math.abs((d / m.mag) ** 2 / m.bright - 1) < 0.1, m.name); }
});
