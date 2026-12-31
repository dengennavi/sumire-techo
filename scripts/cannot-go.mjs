// 「行けなくなったとき」ページ用：公式リセールに出せるかと締切（計算だけ。画面は cannot-go.html）
// 決まりの出典：公式のご利用ガイド「公式リセールサービス」と、よくあるご質問 202・1185・1184（2027-01-01確認）
import { jstDay, openShows, isEvent, saleOf } from "./next-chance.mjs";
const W = "日月火水木金土", HOUR = 3600e3;
export const addDay = (d, n) => new Date(Date.parse(d.slice(0, 10) + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const fmt = (s) => { const x = new Date(s.slice(0, 10) + "T00:00:00Z"); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}（${W[x.getUTCDay()]}）${s.length > 10 ? s.slice(11, 16) : ""}`; };
export const SOURCES = { friends: "友の会の先行", idplus: "共通ID＋の先行", sale: "一般前売（公式Web）", resale: "公式リセール", other: "そのほか（貸切・カード会社・プレイガイドなど）" };

// 出品は公演日の前日18:00まで、購入は前日23:59まで
export const sellDeadline = (perf) => `${addDay(perf, -1)}T18:00+09:00`;
export const isClosed = (perf, now) => Date.parse(sellDeadline(perf)) <= now;
// いま出品が間に合う、いちばん早い公演日
export const firstDay = (now) => { const d = addDay(jstDay(now), 1); return isClosed(d, now) ? addDay(d, 1) : d; };
export const leftText = (ms) => { const h = Math.floor(ms / HOUR); return h >= 48 ? `あと${Math.floor(h / 24)}日` : h >= 1 ? `あと約${h}時間` : `あと${Math.max(1, Math.floor(ms / 60e3))}分`; };

// その日に上演期間が重なる公演（トークイベントなどは後ろ）
export const showsOn = (shows, perf, now) => openShows(shows, now).filter((s) => s.run.start <= perf && perf <= s.run.end).sort((a, b) => isEvent(a) - isEvent(b));

// show = buildShows の1件。無いときは miss に理由（load=読み込めない / loading=読み込み中 / none=その日の公演が一覧にない / skip=一覧にないと答えた）
export function diagnose({ source, ticket, perf, show = null, miss = "none", now }) {
  if (source === "other") return { status: "ask", title: "買ったところに確認してください", why: "公式リセールに出せるのは、宝塚歌劇Webチケットサービスで買ったチケットだけです。" };
  if (ticket === "issued") return { status: "no", title: "公式リセールには出せません", why: "出せるのは、まだ発券していないチケットだけです。" };
  if (ticket === "mail") return { status: "no", title: "公式リセールには出せません", why: "郵送で受け取る公演は対象外です。" };
  const deadline = sellDeadline(perf), left = Date.parse(deadline) - now, today = jstDay(now);
  if (left <= 0) {
    const buyOpen = today < perf; // 購入は前日23:59まで
    return { status: "closed", deadline, buyOpen, title: perf < today ? "この観劇日は過ぎています" : "出品の受付は終わりました", why: `締切は ${fmt(deadline)} でした。` };
  }
  const sale = show ? saleOf(show) : null, from = sale ? addDay(sale.at, 3) : null, base = { deadline, left, from, conflict: !!sale?.conflict };
  const resale = show?.extra?.resale ?? "unknown";
  if (resale !== "listed") {
    const why = !show ? { load: "公演の情報を読み込めませんでした。", loading: "公演の情報を読み込んでいます。", none: "この日の公演を、このサイトの一覧で確認できませんでした。日付もお確かめください。", skip: "一覧にない公演なので、このサイトでは確認できていません。" }[miss]
      : resale === "none" ? `公式の公演ページにリセールの記載がありませんでした。${fmt(show.extra.checked)}に確認しました。`
      : "この公演に公式リセールがあるか、まだ確認できていません。";
    return { ...base, status: "check", title: "出品できるか、公式で確認してください", why };
  }
  // 前売から3日後が、出品の締切日より後（前売のすぐ後の公演）
  if (from > addDay(perf, -1)) return { ...base, from: null, status: "check", title: "出品できるか、公式で確認してください", why: "一般前売日の3日後が、出品の締切より後になる公演です。" };
  if (from > today) return { ...base, status: "later", title: `出品できるのは ${fmt(from)} からです`, why: "公式リセールは、一般前売日の3日後に始まります。" };
  return { ...base, status: "can", title: "いま、公式リセールの出品期間中です", why: "出品できるかは、チケットごとに公式の画面でご確認ください。" };
}

// カレンダーの通知。もう過ぎた時刻は入れない
export function alarmTimes(perf, now) {
  return [`${addDay(perf, -2)}T20:00+09:00`, `${addDay(perf, -1)}T12:00+09:00`, `${addDay(perf, -1)}T17:00+09:00`].filter((t) => Date.parse(t) > now);
}
// 自分のカレンダーに入れるファイル（前日17:30〜18:00の予定）
export function reminderIcs(perf, uid, now) {
  const end = Date.parse(sellDeadline(perf)), start = end - HOUR / 2, d = fmt(perf);
  const z = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const name = `リセール出品は18:00まで ${d}公演`;
  const alarms = alarmTimes(perf, now).flatMap((t) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${name}`, `TRIGGER:-PT${(start - Date.parse(t)) / 60e3}M`, "END:VALARM"]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sumire-techo//resale//JA", "BEGIN:VEVENT", `UID:${uid}@sumire-techo`, `DTSTAMP:${z(now)}`, `DTSTART:${z(start)}`, `DTEND:${z(end)}`, `SUMMARY:${name}`, ...alarms, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
