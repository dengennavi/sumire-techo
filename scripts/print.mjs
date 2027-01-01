// 「印刷できる紙」の中身（print.html）。大きさは print.html の CSS が mm で決める
// 1枚は 182×268mm まで。A4から上下左右14mmの余白を引いた広さに入れ、余白を指定できない端末でもはみ出しにくくする
export const KINDS = { note: "観劇ノート", letter: "便箋", label: "写真の背ラベル", divider: "写真の仕切り", disc: "ディスク目録" };
export const COLORS = { ふじ色: "#9c7fd1", みどり: "#5fae88", もも色: "#e58ab0", あお: "#6b98d8", やまぶき: "#e2b93b", はい色: "#8a8a92" };
export const DISC_COLS = ["番号", "作品名", "上演年", "組・団体", "劇場", "録画日", "内容", "置き場所", "メモ"];
export const DISC_SAMPLE = [["1", "（例）作品の名前", "2026", "（例）団体名", "（例）劇場名", "2026-12-31", "芝居", "青いケース 1段目", "見本の行。消して使う"]];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const line = (t) => `<div class="ln">${t}</div>`;
export const pages = (rows, size) => { const r = []; for (let i = 0; i < Math.max(1, rows.length); i += size) r.push(rows.slice(i, i + size)); return r; };

// 目録のCSV。表計算ソフトは Shift_JIS で保存することがある
export function decode(buf) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("shift_jis").decode(buf); }
}
// 引用符が閉じていないと何行もつながってしまうので、その行番号を付けて止める
export function parseCsv(text) {
  text = String(text).replace(/^\uFEFF/, "");
  const rows = []; let row = [], cell = "", q = false, closed = false;
  const bad = () => Object.assign(new Error("quote"), { row: rows.length + 1 });
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else { q = false; closed = true; } } else cell += c; }
    else if (closed && !/[,\r\n \t]/.test(c)) throw bad();
    else if (c === '"' && cell === "") q = true;
    else if (c === ",") { row.push(cell); cell = ""; closed = false; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; closed = false; }
    else cell += c;
  }
  if (q) throw bad();
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
export const toCsv = (rows) => "\uFEFF" + rows.map((r) => r.map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\r\n") + "\r\n";
export const discTemplate = () => toCsv([DISC_COLS, ...DISC_SAMPLE]);
// 見出しの順番が入れ替わっていても読む。「作品名」の見出しがないファイルは null
export function discRows(text) {
  const [head, ...body] = parseCsv(text);
  if (!head) return null;
  const at = DISC_COLS.map((c) => head.findIndex((h) => h.trim() === c));
  if (at[1] < 0) return null;
  return body.map((r) => at.map((i) => (i < 0 ? "" : (r[i] ?? "").trim())));
}

// 読んだ行と、画面に出す知らせ。読めないときは空の目録に戻す
export function readDisc(text) {
  const back = "目録は空に戻しました。";
  try {
    const rows = discRows(text);
    if (!rows) return { rows: [], msg: `読めませんでした。1行目の見出しに「作品名」があるか確かめ、「CSV（カンマ区切り）」で保存してください。${back}` };
    if (!rows.length) return { rows, msg: "見出しだけで、中身の行がありませんでした。" };
    const [head, ...body] = parseCsv(text), at = DISC_COLS.map((c) => head.findIndex((h) => h.trim() === c));
    const extra = body.some((r) => r.some((c, i) => c.trim() && !at.includes(i)));
    return { rows, msg: `${rows.length}行を読み込みました。${extra ? "ひな型の見出しにない列は、入っていません。" : ""}` };
  } catch (e) {
    if (!e.row) throw e;
    return { rows: [], msg: `読めませんでした。${e.row}行目の引用符（"）が正しく閉じていません。直してから、もう一度選んでください。${back}` };
  }
}

// 名前の欄の上限。超えた分は行の途中で切らず、何行目から入らなかったかを返す
export function limitLines(text, max = 20000, maxLines = 1000) {
  const all = String(text).split("\n"); let n = 0, len = 0;
  while (n < all.length && n < maxLines && len + all[n].length + (n ? 1 : 0) <= max) { len += all[n].length + (n ? 1 : 0); n++; }
  return n === all.length ? { text: String(text), from: 0 } : { text: all.slice(0, n).join("\n"), from: n + 1 };
}

// 0から50mmまでの物差し。左に2mmずらして、端の線が切れないようにする
export const RULER = `<div class="ruler"><svg viewBox="0 0 54 6" aria-hidden="true"><path d="M2 5.5H52${times(51, (i) => `M${i + 2} 5.5V${i % 10 ? (i % 5 ? 4 : 3) : 1}`)}" stroke="#333" stroke-width=".2" fill="none"/></svg><span>端から端まで50mm。定規で測り、49.5〜50.5mmなら合っています。</span></div>`;

function letter(c, vertical) {
  let l = "";
  if (vertical) for (let x = 11; x <= 171; x += 10) l += `<path d="M${x} 20V246"/>`;
  else for (let y = 28; y <= 238; y += 10) l += `<path d="M6 ${y}H176"/>`;
  return `<svg class="letter" viewBox="0 0 182 268" aria-hidden="true"><g stroke="#b9b3bf" stroke-width=".2" fill="none">${l}</g><path d="M6 13H176M6 254H176" stroke="${c}" stroke-width=".8"/>${times(5, (i) => `<circle cx="${8 + i * 6}" cy="7" r="${1.1 + i * 0.25}" fill="${c}"/>`)}</svg>`;
}
function divider(name, tall) {
  const rows = ["観た日・劇場", "写真の枚数", ...Array.from({ length: tall ? 13 : 7 }, (_, i) => String(i + 1))];
  return `<div class="div${tall ? " tall" : ""}"><div class="in"><small>作品</small><b>${esc(name)}</b>${rows.map(line).join("")}</div></div>`;
}
function disc(rows) {
  const w = [7, 21, 8, 12, 12, 12, 9, 11, 8];
  return `<table><colgroup>${w.map((x) => `<col style="width:${x}%">`).join("")}</colgroup><tr>${DISC_COLS.map((t) => `<th>${t}</th>`).join("")}</tr>${times(22, (i) => `<tr>${DISC_COLS.map((_, j) => `<td><div class="cell">${esc(rows[i]?.[j])}</div></td>`).join("")}</tr>`)}</table>`;
}
const note = () => `<h2>観劇ノート</h2><div class="nt">${["作品", "観た日　　　　　　　開演", "劇場", "席", "一緒に行った人", "かかったお金"].map(line).join("")}</div>${[[50, "半券を貼るところ（貼る前に半券の写しを取ると安心です）"], [30, "一番心に残った場面"], [30, "気になった人と、見分ける手がかり（衣装・立ち位置・曲）"], [62, "感想"], [22, "次に観るとき、確かめたいこと"]].map(([h, t]) => `<div class="box" style="height:${h}mm">${t}</div>`).join("")}`;

// 紙ごとのHTML。物差しは1枚目だけに付ける
export function sheets(st, rows = []) {
  const n = String(st.lines ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
  const r = st.kind === "label" ? pages(n, 12).map((p) => `<div class="spines">${times(12, (i) => `<div class="spine">${esc(p[i])}</div>`)}</div><div class="caps">${times(12, (i) => `<div class="cap"><small>作品・日付・場面</small><div>${esc(p[i])}</div></div>`)}</div>`)
    : st.kind === "divider" ? pages(n, 2).map((p) => divider(p[0], st.tall) + divider(p[1], st.tall))
    : st.kind === "disc" ? pages(rows, 22).map(disc)
    : st.kind === "letter" ? [letter(COLORS[st.color], st.vertical)] : [note()];
  if (st.ruler !== false) r[0] += RULER;
  return r;
}
