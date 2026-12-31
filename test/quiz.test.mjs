import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUIZ, quiz } from "../scripts/quiz.mjs";
test("10問：選択肢は3つで、正解が1つ入る", () => {
  for (let n = 0; n < 50; n++) { const q = quiz(); assert.equal(q.length, 10); for (const x of q) { assert.equal(new Set(x.choices).size, 3); assert.ok(x.choices.includes(x.answer)); } }
});
test("説明は app.js の用語ミニ辞典と同じ", () => {
  const src = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  for (const [w, , note] of QUIZ) assert.ok(src.includes(`["${w}", "${note}"]`), w);
});
