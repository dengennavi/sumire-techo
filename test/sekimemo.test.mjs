import test from "node:test";
import assert from "node:assert/strict";
import { KEY, load, save, make, hints, toText } from "../scripts/sekimemo.mjs";
const store = (v) => { const m = new Map(v ? [[KEY, v]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) }; };
const v = { t: "taka", floor: "2", row: "3", number: "Ｌ2", view: "good", opera: true, date: "2026-12-30", text: "近い" };
test("作って保存し、読み戻せる", () => { const s = store(), x = make(v, 1); assert.equal(KEY, "sumire-sekimemo"); assert.equal(x.grade, "A"); assert.equal(x.number, "L2"); assert.ok(save(s, [x])); assert.deepEqual(load(s), [x]); assert.match(toText([x]), /2階3列L2番（A席）よく見えた・オペラグラス使用 近い/); });
test("こわれた保存は空として扱い、保存できなければ false", () => { assert.deepEqual(load(store("{")), []); assert.deepEqual(load(store('[null,{},{"t":"taka","view":"good"}]')), []); assert.equal(save({ setItem() { throw new Error(); } }, []), false); });
test("ない席・見え方なしは断る", () => { assert.ok(make({ ...v, row: "40" }, 1).error); assert.ok(make({ ...v, number: "99" }, 1).error); assert.ok(make({ ...v, view: "" }, 1).error); });
test("よく見えた範囲が先に出る", () => { const h = hints([make({ ...v, floor: 1, row: 25, number: "5", view: "bad" }, 1), make(v, 2), make({ ...v, row: 5 }, 3)]); assert.equal(h[0].zone, "2階"); assert.equal(h[0].good, 2); assert.equal(h[1].bad, 1); });
