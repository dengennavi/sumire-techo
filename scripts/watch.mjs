// 見張り当番表（watch.html）の公演の一覧。日程は「外れた…」ページ（hazure.html）と同じ読み方：mergePlanned → buildShows → saleOf
import { buildShows, openShows, saleOf, isEvent, jstDay } from "./next-chance.mjs";
import { mergePlanned } from "./friends-pdf-parse.mjs";
const addDay = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// 当番表の保存と「みんなの見張り」で使ってきた公演の名前。変えると、今ある書き込みが見えなくなる
const nameOf = (e) => `${e.troupe}|${e.venue ?? ""}|${e.show}`;

// board = みんなの見張りの名前。掲示板（gas/watch-board.gs）は schedule.json にある公演だけ受け付けるので、無い公演は null
// keys = この端末の保存を探す名前（先頭に保存する）
export function watchShows(events, plan, extra, now) {
  const raw = new Map(events.map((e) => [e.id, e])), today = jstDay(now);
  return openShows(buildShows(mergePlanned(events, plan ?? []), extra ?? []), now).map((s) => {
    const news = [...new Set(s.events.map((e) => raw.get(e.id)).filter((e) => e?.troupe && e.show).map(nameOf))];
    const keys = [...new Set([...news, ...[...s.events, s.extra].filter(Boolean).map(nameOf)])];
    const sale = saleOf(s), end = addDay(s.run.end, -1), start = sale ? addDay(sale.at.slice(0, 10), 3) : null;
    return { board: news[0] ?? null, keys, troupe: s.troupe, venue: s.venue, show: s.show, run: s.run, event: isEvent(s),
      has: s.extra?.resale ?? "unknown", conflict: !!sale?.conflict, resale: start && start <= end ? { start, end, open: start <= today && today <= end } : null };
  }).sort((a, b) => a.event - b.event); // トークイベントなどは後ろ
}
// 端末に残っている当番表。前の版の名前で保存した分も読む
export const savedOf = (store, s) => { const k = s.keys.find((x) => store[x] && typeof store[x] === "object"); return k ? store[k] : {}; };
// 最初に選ぶ公演：前に見ていた公演 → 当番表が残っている公演 → 今リセールの期間中の公演
export function firstIndex(shows, store) {
  const hit = (f) => { const i = shows.findIndex(f); return i < 0 ? null : i; };
  const filled = (s) => { const v = savedOf(store, s); return !!v.day || (Array.isArray(v.names) && v.names.some(Boolean)); };
  return hit((s) => s.keys.includes(store.lastKey)) ?? hit(filled) ?? hit((s) => s.has === "listed" && s.resale?.open) ?? 0;
}
