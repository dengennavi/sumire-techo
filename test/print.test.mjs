import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KINDS, COLORS, DISC_COLS, RULER, sheets, pages, parseCsv, discRows, readDisc, limitLines, discTemplate, decode } from "../scripts/print.mjs";
const st = (o) => ({ kind: "note", color: "ふじ色", lines: "", vertical: false, tall: false, ruler: true, ...o });
test("空でもすべての紙が1枚できる", () => {
  for (const kind of Object.keys(KINDS)) for (const color of Object.keys(COLORS)) assert.equal(sheets(st({ kind, color })).length, 1);
});
test("名前が増えると紙が増え、1つも落ちない", () => {
  const names = Array.from({ length: 13 }, (_, i) => `見本<${i}>`), a = sheets(st({ kind: "label", lines: names.join("\n\n") })), b = sheets(st({ kind: "divider", lines: names.join("\n") }));
  assert.equal(a.length, 2); assert.equal(b.length, 7);
  for (let i = 0; i < 13; i++) { assert.equal(a.join("").split(`見本&lt;${i}&gt;`).length - 1, 2); assert.ok(b.join("").includes(`見本&lt;${i}&gt;`)); }
});
test("便箋の縦書きと横書き、仕切りの縦長と横長は別の紙", () => {
  for (const [kind, k] of [["letter", "vertical"], ["divider", "tall"]]) assert.notEqual(sheets(st({ kind }))[0], sheets(st({ kind, [k]: true }))[0]);
  assert.equal(pages([], 12).length, 1);
});
test("50mmの物差しは1枚目だけに付き、外せる", () => {
  const xs = [...RULER.matchAll(/M(\d+) 5\.5V/g)].map((m) => +m[1]);
  assert.equal(xs.length, 51); assert.equal(xs.at(-1) - xs[0], 50);
  const lines = "あ\nい\nう";
  assert.deepEqual(sheets(st({ kind: "divider", lines })).map((h) => h.includes("ruler")), [true, false]);
  for (const kind of Object.keys(KINDS)) assert.ok(!sheets(st({ kind, ruler: false })).join("").includes("ruler"));
});
test("目録のCSVを読み、23行なら2枚になる", () => {
  assert.equal(discRows(discTemplate()).length, 1);
  assert.deepEqual(discRows("作品名,番号\r\n\"春,夏\"\"の\"\"\n舞台\",7\r\n")[0].slice(0, 2), ["7", '春,夏"の"\n舞台']);
  assert.equal(discRows("題,番号\nあ,1"), null); assert.equal(discRows(""), null);
  const rows = Array.from({ length: 23 }, (_, i) => DISC_COLS.map((_, j) => (j === 1 ? `<作品${i}>` : ""))), h = sheets(st({ kind: "disc" }), rows);
  assert.equal(h.length, 2); for (let i = 0; i < 23; i++) assert.ok(h.join("").includes(`&lt;作品${i}&gt;`));
  assert.equal(decode(new Uint8Array([0x8d, 0xec, 0x95, 0x69, 0x96, 0xbc])), "作品名"); assert.deepEqual(parseCsv("\n\n"), []);
});
test("観劇ノートは、写真を貼ることも写真のコピーも勧めない", () => {
  const h = sheets(st({}))[0];
  assert.ok(h.includes("半券を貼るところ")); assert.doesNotMatch(h, /写真|コピー/);
});
test("名前の欄は、2,399字・100行がそのまま入り、上限を超えたら行の切れ目で止めて知らせる", () => {
  const t = Array.from({ length: 100 }, (_, i) => `${String(i + 1).padStart(3, "0")} 2026年12月31日の観劇の記録です`).join("\n");
  assert.deepEqual(limitLines(t), { text: t, from: 0 });
  assert.deepEqual(limitLines("ああ\nいい\nうう", 5), { text: "ああ\nいい", from: 3 });
  assert.deepEqual(limitLines("ああ\nいい", 5).from, 0); assert.equal(limitLines("あ\n".repeat(1001)).from, 1001);
  assert.deepEqual(limitLines("ああああああ", 5), { text: "", from: 1 });
  assert.ok(!readFileSync(new URL("../print.html", import.meta.url), "utf8").includes("maxlength"));
});
test("閉じていない引用符があれば、行をつなげずに止めて行番号を出す", () => {
  for (const t of ['番号,作品名\n1,"春,2026\n2,夏\n3,秋', '番号,作品名\n1,"春\n2,"夏"\n3,秋']) {
    const r = readDisc(t); assert.deepEqual(r.rows, []); assert.match(r.msg, /読めませんでした。2行目の引用符/);
  }
  assert.equal(readDisc('番号,作品名\n1,"春" \n2,夏"の"\n').rows.length, 2);
});
test("読めないCSV・見出しだけのCSVは空の目録になり、余った列は知らせる", () => {
  for (const t of ["題\nx", "", "番号\t作品名\n1\t春"]) { const r = readDisc(t); assert.deepEqual(r.rows, []); assert.match(r.msg, /読めませんでした.*空に戻しました/); }
  assert.match(readDisc("番号,作品名").msg, /見出しだけ/);
  assert.equal(readDisc("番号,作品名\n1,春").msg, "1行を読み込みました。");
  assert.match(readDisc("番号,作品名\n1,春,余り").msg, /1行.*入っていません/); assert.match(readDisc("作品名,色\n春,赤").msg, /入っていません/);
});
test("印刷する紙に、劇団・組の名前を入れない", () => {
  const all = Object.keys(KINDS).flatMap((kind) => [false, true].flatMap((v) => sheets(st({ kind, vertical: v, tall: v })))).join("") + Object.keys(COLORS).join("");
  assert.doesNotMatch(all, /宝塚|タカラヅカ|TAKARAZUKA|[花月雪星宙]組|専科/i);
});
test("紙の寸法の指定が変わっていない", () => {
  const css = readFileSync(new URL("../print.html", import.meta.url), "utf8");
  for (const s of [".sheet{width:182mm;height:268mm", ".spine{width:12mm;height:150mm", ".div{width:178mm;height:127mm", "@page{size:A4 portrait;margin:14mm}", ".ruler svg{width:54mm;height:6mm"]) assert.ok(css.includes(s), s);
});
