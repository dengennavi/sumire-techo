// 自分の席メモ。端末の中だけに保存する
import { findSeat, THEATERS } from "./seki.mjs";
export const KEY = "sumire-sekimemo";
export const VIEW = { good: "よく見えた", ok: "ふつう", bad: "見えにくかった" };
export const load = (store) => { try { const l = JSON.parse(store.getItem(KEY)); return Array.isArray(l) ? l.filter((x) => x && THEATERS[x.t] && VIEW[x.view] && x.floor && x.row && typeof x.number === "string").map((x) => ({ ...x, date: String(x.date ?? ""), text: String(x.text ?? "") })) : []; } catch { return []; } };
export const save = (store, l) => { try { store.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } };
export function make(v, id) {
  const s = findSeat(v.t, Number(v.floor), Number(v.row), v.number);
  if (!s.ok) return { error: s.why === "row" ? "その列は座席表にありません。" : "その番号は座席表にありません。チケットの列と番号を確かめてください。" };
  if (!VIEW[v.view]) return { error: "見え方を選んでください。" };
  return { id, t: s.t, floor: s.floor, row: s.row, number: s.label, grade: s.grade, date: /^\d{4}-\d{2}-\d{2}$/.test(v.date ?? "") ? v.date : "", view: v.view, opera: v.opera === true, text: String(v.text ?? "").slice(0, 200) };
}
// 同じ劇場・階・近い列をまとめ、次に選ぶときの手がかりにする
export const zone = (x) => x.floor === 2 ? "2階" : x.row <= 10 ? "1階 1〜10列" : x.row <= 20 ? "1階 11〜20列" : "1階 21列から後ろ";
export function hints(l) {
  const m = new Map();
  for (const x of l) { const k = `${x.t}|${zone(x)}`, h = m.get(k) ?? { t: x.t, zone: zone(x), good: 0, ok: 0, bad: 0, opera: 0, n: 0 }; h[x.view]++; h.n++; if (x.opera) h.opera++; m.set(k, h); }
  return [...m.values()].sort((a, b) => b.good - b.bad - (a.good - a.bad) || b.n - a.n);
}
export const toText = (l) => l.map((x) => `${x.date || "日付なし"} ${THEATERS[x.t].name} ${x.floor}階${x.row}列${x.number}番（${x.grade}席）${VIEW[x.view]}${x.opera ? "・オペラグラス使用" : ""}${x.text ? ` ${x.text}` : ""}`).join("\n");
