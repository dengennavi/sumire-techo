// style.css：リンクと薄いボタンの文字（--accent-ink）が、暗い画面のどの背景でも読めるか。明るい画面の色は変えない
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const [light, dark] = [css.slice(0, css.indexOf("@media (prefers-color-scheme:dark)")), css.slice(css.indexOf("@media (prefers-color-scheme:dark)"), css.indexOf("*{box-sizing"))];
const vars = (s, sel) => Object.fromEntries([...(s.split(sel + "{")[1]?.split("}")[0] ?? "").matchAll(/--([\w-]+):\s*(#\w+)/g)].map((m) => [m[1], m[2]]));
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("暗い画面：組の色を選んでいないページと5組すべてで、明るさの比が4.5以上", () => {
  const root = vars(dark, ":root");
  for (const sel of [":root", "[data-t=hana]", "[data-t=tsuki]", "[data-t=yuki]", "[data-t=hoshi]", "[data-t=sora]"]) {
    const ink = vars(dark, sel)["accent-ink"];
    assert.ok(ink, sel);
    for (const b of ["bg", "card", "soft"]) assert.ok(ratio(ink, root[b]) >= 4.5, `${sel} ${b} ${ratio(ink, root[b]).toFixed(2)}`);
  }
});
test("明るい画面の色は前のまま", () => {
  const want = { ":root": "#6a3fb8", "[data-t=hana]": "#b8326f", "[data-t=tsuki]": "#8a6d00", "[data-t=yuki]": "#1f7a50", "[data-t=hoshi]": "#2459b0", "[data-t=sora]": "#6a3fb8" };
  for (const [sel, c] of Object.entries(want)) assert.equal(vars(light, sel)["accent-ink"], c);
});
