// どこで見られるか（画面なし）。時刻は日本時間 "YYYY-MM-DDTHH:MM+09:00"
export const mdw = (s) => { const d = s.slice(0, 10); return `${+d.slice(5, 7)}月${+d.slice(8, 10)}日（${"日月火水木金土"[new Date(d + "T00:00:00Z").getUTCDay()]}）`; };
const jst = (ms) => new Date(ms + 9 * 36e5).toISOString().slice(0, 10);

// ended=終わった / tba=発売日が未発表 / pre=先行抽選の受付中 / soon=これから発売 / open=販売中 / closed=発売期間が終わった
export function state(it, now) {
  const t = (s) => Date.parse(s);
  if (now >= t(it.at) && !(it.to && now < t(it.to))) return "ended";
  if (it.pre && now >= t(it.pre.from) && now < t(it.pre.to)) return "pre";
  if (!it.from) return "tba";
  if (now < t(it.from)) return "soon";
  return it.to && now >= t(it.to) ? "closed" : "open";
}
// 表が古いときは「未発表」と言い切らない
export const label = (it, now, old) => ({ pre: "先行抽選を受付中", open: "販売期間中", soon: "これから発売", closed: it.kind === "映画館" ? "一般発売は終了" : "販売は終了", tba: old ? "発売日は公式で" : "発売日は未発表" })[state(it, now)];

// 終わった回を消し、近い順に並べる。回が全部終わった公演は出さない
export function visible(works, now, kind = "すべて") {
  return works.map((w) => ({ ...w, items: w.items.filter((i) => state(i, now) !== "ended" && (kind === "すべて" || i.kind === kind)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) }))
    .filter((w) => w.items.length).sort((a, b) => Date.parse(a.items[0].at) - Date.parse(b.items[0].at));
}
// 確かめてから14日以上たったら、その日数。新しければ null
export function stale(checked, now, limit = 14) {
  const n = Math.round((Date.parse(jst(now)) - Date.parse(checked)) / 864e5);
  return n >= limit ? n : null;
}
// 映画館の電話受付は、一般発売より早く終わる。発売期間が終わったら出さない
export const telText = (it, now) => (!it.tel || ["closed", "ended"].includes(state(it, now)) ? "" : now < Date.parse(it.tel) ? `電話の受付は${mdw(it.tel)}${it.tel.slice(11, 16)}まで` : "電話の受付は終わりました");
export const discText = (d, now) => `${mdw(d.date)}${jst(now) >= d.date ? "に発売" : "発売予定"}。${d.price}`;
