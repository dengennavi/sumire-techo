// 千秋楽の日付：公演データから、今日以降に終わる公演を早い順に返す（日付は日本時間）
export const THEATERS = ["宝塚大劇場", "東京宝塚劇場"];
export const jstToday = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
export const jpDate = (s) => { const x = new Date(s + "T00:00:00Z"); return `${x.getUTCFullYear()}年${x.getUTCMonth() + 1}月${x.getUTCDate()}日（${"日月火水木金土"[x.getUTCDay()]}）`; };
export const daysLeft = (end, today) => Math.round((Date.parse(end) - Date.parse(today)) / 864e5);
export const leftText = (n) => (n === 0 ? "今日です" : n === 1 ? "明日です" : `あと${n}日`);

// events: schedule.json と friends-plan.json の events、ticket-extra.json の shows をつないだもの。
// 同じ組・同じ劇場で期間が重なる行は同じ公演とみなし、公式のお知らせが新しい行を使う（予定だけの行は日付なし＝いちばん古い扱い）
export function lastDays(events, today) {
  const rows = events
    .filter((e) => THEATERS.includes(e?.venue) && e.troupe && /^\d{4}-\d\d-\d\d$/.test(e.run?.start ?? "") && /^\d{4}-\d\d-\d\d$/.test(e.run?.end ?? ""))
    .sort((a, b) => (b.newsDate ?? "").localeCompare(a.newsDate ?? ""));
  const out = [];
  for (const e of rows) {
    const same = out.find((o) => o.troupe === e.troupe && o.venue === e.venue && o.start <= e.run.end && e.run.start <= o.end);
    if (!same) out.push({ troupe: e.troupe, venue: e.venue, show: e.show ?? "", start: e.run.start, end: e.run.end, conflict: false });
    else if (same.end !== e.run.end) same.conflict = true;
  }
  return out.filter((o) => o.end >= today).sort((a, b) => a.end.localeCompare(b.end));
}
