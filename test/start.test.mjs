import test from "node:test";
import assert from "node:assert/strict";
import { plan, STEPS, resaleNote } from "../scripts/start.mjs";

test("買い方：登録が先。会員の先行は、これから発売の公演で、その会員にだけ出す", () => {
  assert.deepEqual(plan({ when: "soon", member: "none" }), ["id", "seats", "resale", "day"]);
  assert.deepEqual(plan({ when: "later", member: "none" }), ["id", "sale", "resale"]);
  assert.deepEqual(plan({ when: "later", member: "friends" }), ["link", "friends", "sale", "resale"]);
  assert.deepEqual(plan({ when: "later", member: "idplus" }), ["idplus", "sale", "resale"]);
  for (const when of ["soon", "later"]) for (const member of ["none", "idplus", "friends"]) for (const k of plan({ when, member })) assert.ok(STEPS[k]);
});
test("リセール：友の会の先行分を買えるのは会員だけ", () => {
  assert.match(resaleNote("none"), /会員だけ/); assert.match(resaleNote("idplus"), /会員だけ/); assert.doesNotMatch(resaleNote("friends"), /だけ/);
});
