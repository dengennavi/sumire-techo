import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../scripts/sanpo.mjs";
const ids = (r) => r.stops.map((x) => x.id), out = (r) => r.out.map((x) => x.id);
test("公演日程：表の終わりと休演日が公式と合う", () => {
  const S = M.SHOWS; assert.equal(Object.keys(S).length, 24 + 44 + 44 + 44);
  assert.deepEqual([S["2027-01-24"], S["2027-01-30"], S["2027-03-13"], S["2027-03-14"], S["2027-01-07"], S["2027-02-25"]], ["13", "13", "11,15", "12", "13,s", "13,s"]);
  assert.deepEqual(Object.keys(S).filter((d) => S[d] === "x").map((d) => d.slice(5)), ["01-04", "01-08", "01-11", "01-18", "02-01", "02-08", "02-15", "02-22", "02-26", "03-01", "03-08", "03-22", "03-29", "04-05", "04-12", "04-16", "04-19", "04-26", "05-10", "05-17", "05-24", "05-31", "06-04", "06-07", "06-14"]);
  assert.deepEqual(["2027-03-20", "2027-04-01", "2027-04-15", "2027-04-27", "2027-05-01", "2027-05-02", "2027-05-08", "2027-06-01", "2027-06-03", "2027-06-13", "2027-06-20"].map((d) => S[d]), ["13", "11", "13,s", "k,15", "11,15", "12", "13", "11,15", "13,s", "k,15", "12"]);
  assert.deepEqual(["2027-01-24", "2027-01-25", "2027-01-29", "2027-03-14", "2027-03-15", "2027-03-19", "2027-03-20", "2027-05-02", "2027-05-03", "2027-05-07", "2027-05-08"].map((d) => M.showDay(d).gap), [false, true, true, false, true, true, false, false, true, true, false]);
  assert.equal(M.showDay("2027-06-21").known, false);
});
test("休館日をよける", () => {
  const off = (k, d) => !!M.PLACES[k].off(d);
  // 年末年始、月曜、祝日の月曜と次の平日、大型連休
  assert.deepEqual(["2027-01-04", "2027-01-05", "2027-01-11", "2027-01-12", "2027-01-18", "2027-03-22", "2027-03-23", "2027-05-03", "2027-05-05", "2027-05-06", "2027-05-07"].map((d) => off("arts", d)), [true, false, false, true, true, false, true, false, false, true, false]);
  assert.deepEqual(["2027-01-04", "2027-01-05", "2027-01-11", "2027-01-12", "2027-01-18", "2027-03-30"].map((d) => off("sumire", d)), [true, false, false, false, true, true]);
  assert.deepEqual(["2027-03-04", "2027-03-05", "2027-03-08", "2027-03-22", "2027-04-12"].map((d) => off("tezuka", d)), [true, false, true, false, true]);
  assert.deepEqual(["2027-01-08", "2027-01-26", "2027-03-15", "2027-07-01", "2027-01-06", "2027-04-01"].map((d) => off("dendo", d)), [true, true, true, true, false, false]);
});
test("どの日・どの選び方でも、時間におさまり、開いている間に着く", () => {
  for (let t = Date.parse("2027-01-01"); t <= Date.parse(M.LAST_DAY); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    for (const s of M.startsOn(d)) for (const l of M.LENGTHS) {
      const r = M.course(d, s.id, l.id), m = `${d} ${s.id} ${l.id}`;
      assert.ok(r.stops.length >= 2 && ids(r).includes("hana"), m); assert.ok(r.end - r.start <= l.min - 10, m);
      let at = r.start;
      for (const x of r.stops) {
        assert.equal(x.from, at + x.walk, m); at = x.to; const p = M.PLACES[x.id]; assert.equal(p.off(d), "", m);
        if (p.open) { const [o, last, c] = p.open(d).map(M.toMin); assert.ok(x.from >= o && x.from <= last && x.to <= c, m + x.id); }
      }
      assert.equal(r.end, at + r.back, m); assert.ok(out(r).every((x) => !ids(r).includes(x)), m);
    }
  }
});
test("時間に合わせて行き先が変わる", () => {
  assert.deepEqual(ids(M.course("2027-01-06", "am", "h1")), ["hana", "arts"]);
  assert.deepEqual(ids(M.course("2027-01-06", "am", "h2")), ["hana", "arts", "sumire"]);
  assert.ok(ids(M.course("2027-01-06", "am", "half")).includes("rest"));
  assert.ok(out(M.course("2027-01-06", "a13", "h2")).includes("sumire")); // 16時の受付に間に合わない
  assert.ok(!ids(M.course("2027-02-11", "a11", "half")).includes("tezuka"));
});
test("開演に間に合うか", () => {
  assert.deepEqual(M.course("2027-01-06", "am", "h2").next, { late: [], ok: ["13:00"] });
  assert.deepEqual(M.course("2027-01-06", "am", "half").next.late, ["13:00"]);
  assert.deepEqual(M.course("2027-02-10", "am", "h1").next, { late: ["11:00"], ok: ["15:30"] });
});
test("その日に無い公演の「あと」は出さない", () => {
  const a = (d) => M.startsOn(d).map((x) => x.id).join();
  assert.equal(a("2027-01-08"), "am"); assert.equal(a("2027-01-06"), "am,a13"); assert.equal(a("2027-02-10"), "am,a11"); assert.equal(a("2027-06-01"), "am,a11"); assert.equal(a("2027-07-01"), "am,a11,a13"); assert.equal(a("2027-01-24"), "am");
  for (const d of ["2027-01-02", "2027-01-10", "2027-03-07"]) assert.equal(a(d), "am,a11");
  assert.deepEqual(["2027-01-02", "2027-01-10", "2027-03-07", "2027-04-21"].map((d) => !!M.startsOn(d)[1].guess), [false, true, true, true]); assert.equal(a("2027-03-14"), "am");
});
test("お知らせはその日を過ぎると消え、料金は日で変わる", () => {
  const n = (d) => M.notesOn(d).join(); assert.match(n("2027-01-04"), /年末年始/); assert.doesNotMatch(n("2027-01-05"), /年末年始/);
  assert.match(n("2027-03-04"), /長期休館/); assert.doesNotMatch(n("2027-03-05"), /長期休館/); assert.match(n("2027-04-12"), /^日帰り温泉[^,]*$/);
  assert.match(M.PLACES.tezuka.fee("2027-02-28"), /700円/); assert.match(M.PLACES.tezuka.fee("2027-03-05"), /900円/);
});
test("日にちの間違いを受け付けない", () => {
  for (const d of ["", "2027-02-30", "x", null]) { assert.equal(M.isDay(d), false); assert.throws(() => M.course(d, "am", "h1")); }
  assert.throws(() => M.course("2027-02-10", "z", "h1")); assert.equal(M.jstToday(Date.parse("2027-01-01T15:00:00Z")), "2027-01-02");
});
test("今日を選んで、歩き始めが過ぎたら分かる", () => {
  const p = (d, now) => M.isPast(d, "am", "2027-01-06", now);
  assert.deepEqual([p("2027-01-06", 600), p("2027-01-06", 601), p("2027-01-07", 601)], [false, true, false]);
  assert.equal(M.jstMin(Date.parse("2027-01-06T01:30:00Z")), 630);
});
