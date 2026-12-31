// 「ファンレターの宛先」の計算（tegami.html）。宛先の文字は tegami.html に直接書いてある
// 出典：公式のよくあるご質問 133（2027-01-01確認）
const TOKYO = "東京宝塚劇場", SOON = 7;
// その組の、いま上演期間に入っている公演。劇場ごとに1つにまとめる
export function runningNow(events, troupe, today) {
  const m = new Map();
  for (const e of events) {
    if (e?.troupe !== troupe || !e.venue || !e.run?.start || !e.run.end || e.run.start > today || e.run.end < today) continue;
    if (!m.has(e.venue) || m.get(e.venue).end < e.run.end) m.set(e.venue, { venue: e.venue, end: e.run.end });
  }
  return [...m.values()];
}
export function advice(run, today) {
  const t = run.find((r) => r.venue === TOKYO);
  if (!t) return run.length ? "main" : "";
  if (Date.parse(t.end) - Date.parse(today) < SOON * 864e5) return "soon";
  return run.length > 1 ? "both" : "tokyo";
}
