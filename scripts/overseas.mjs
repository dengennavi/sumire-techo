// overseas.html（英語のページ）の計算。日付は "YYYY-MM-DD"、時刻つきは日本時間 "YYYY-MM-DDTHH:MM+09:00"
const DAY = 864e5, JST = 540;
const BIG = { 宝塚大劇場: "Takarazuka Grand Theater (Hyogo)", 東京宝塚劇場: "Tokyo Takarazuka Theater (Tokyo)" };
const TROUPES = { 花組: "Flower Troupe", 月組: "Moon Troupe", 雪組: "Snow Troupe", 星組: "Star Troupe", 宙組: "Cosmos Troupe" };

// 公式の英語の公演ページ（english/revue/…/index_takarazuka.html・index_tokyo.html）の控え。確認日 CHECKED
// title は公式の英語の題名、sale は "On sale from"（日本の一般前売）。公演が終われば自動で出なくなる
// ページに出すのは、ここにある公演だけ。公式の英語ページが新しくできたら、ここに1行足す
export const CHECKED = "2027-01-01";
const LONDON = "“The London Way” / “Ivresse Vague”", ARTEMIS = "“Artemis: Shooting for the Heavens” / “Belle Époque”";
export const OFFICIAL = [
  { troupe: "花組", venue: "東京宝塚劇場", title: "“Elisabeth: Rondo of Love and Death”", sale: "2026-11-15", run: { start: "2026-12-19", end: "2027-02-07" } },
  { troupe: "月組", venue: "宝塚大劇場", title: ARTEMIS, sale: "2026-11-21", run: { start: "2026-12-12", end: "2027-01-24" } },
  { troupe: "月組", venue: "東京宝塚劇場", title: ARTEMIS, sale: "2027-01-17", run: { start: "2027-02-13", end: "2027-03-28" } },
  { troupe: "宙組", venue: "宝塚大劇場", title: LONDON, sale: "2027-01-09", run: { start: "2027-01-30", end: "2027-03-14" } },
  { troupe: "宙組", venue: "東京宝塚劇場", title: LONDON, sale: "2027-03-07", run: { start: "2027-04-03", end: "2027-05-16" } },
];

// 内閣府「国民の祝日」CSV（2027-01-01 確認）。表にない年は計算しない
const HOLIDAYS = {
  2026: ["01-01", "01-12", "02-11", "02-23", "03-20", "04-29", "05-03", "05-04", "05-05", "05-06", "07-20", "08-11", "09-21", "09-22", "09-23", "10-12", "11-03", "11-23"],
  2027: ["01-01", "01-11", "02-11", "02-23", "03-21", "03-22", "04-29", "05-03", "05-04", "05-05", "07-19", "08-11", "09-20", "09-23", "10-11", "11-03", "11-23"],
};
const isHoliday = (d) => HOLIDAYS[d.slice(0, 4)].includes(d.slice(5));
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? "") && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const addDays = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

// 日本の発売日の「後の最初の火曜 10:00（日本時間）。火曜が日本の祝日なら水曜」
// check=true は、その水曜も祝日で、公式の決まりだけでは決めきれないとき
export function overseasSale(sale) {
  const s = sale?.slice(0, 10); if (!isDay(s)) return null;
  let d = addDays(s, ((2 - new Date(s).getUTCDay() + 7) % 7) || 7), check = false;
  if (!HOLIDAYS[d.slice(0, 4)]) return null;
  if (isHoliday(d)) { d = addDays(d, 1); check = isHoliday(d); }
  return { at: `${d}T10:00+09:00`, check };
}
// ネットで買える締切：公演日の4日前 5:59（日本時間）。2026年までの日付（入力の途中や打ちまちがい）には出さない
export const deadline = (perf) => (isDay(perf) && perf >= "2027" ? `${addDays(perf, -4)}T05:59+09:00` : null);

// 2つの大きな劇場の公演を、next（これから）・started（発売後、千秋楽の締切まで）に分ける。official にない公演は出さない
// 日本の発売日は 公式ニュース → 友の会の日程表 → 公式英語ページの控え の順に使い、食い違えば differ=true
export function sales(news, plan, now, official = OFFICIAL) {
  const key = (e) => `${e.troupe}|${e.venue}|${e.run.start}`, seen = new Map();
  for (const e of [...news, ...plan, ...official]) {
    if (!BIG[e.venue] || !e.sale || !e.run?.start || !e.run.end || (e.channel && e.channel !== "一般前売")) continue;
    const k = key(e), had = seen.get(k), sale = e.sale.slice(0, 10);
    if (had) { if (had.sale !== sale) had.differ = true; continue; }
    seen.set(k, { troupe: e.troupe, venue: e.venue, sale, run: e.run, differ: false });
  }
  const out = { next: [], started: [] };
  for (const [k, e] of seen) {
    const o = overseasSale(e.sale), en = official.find((x) => key(x) === k); if (!o || !en) continue;
    const r = { ...e, ...o, title: en.title, troupeEn: TROUPES[e.troupe], venueEn: BIG[e.venue], last: deadline(e.run.end) };
    if (!r.last || Date.parse(r.last) < now) continue;
    out[Date.parse(r.at) > now ? "next" : "started"].push(r);
  }
  for (const l of Object.values(out)) l.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return out;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function fmtDay(d) { const t = new Date(d); return `${DOW[t.getUTCDay()]}, ${MON[t.getUTCMonth()]} ${t.getUTCDate()}, ${t.getUTCFullYear()}`; }
// offset は世界標準時との差（分）。日本は540
export function fmtAt(at, offset = JST) {
  const t = new Date(Date.parse(at) + offset * 6e4), h = t.getUTCHours();
  return `${fmtDay(t.toISOString().slice(0, 10))}, ${h % 12 || 12}:${String(t.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
}

// カレンダー用のファイル（10分前のお知らせつき）
const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ""), esc = (s) => s.replace(/[\\;,]/g, "\\$&");
function fold(line) {
  const enc = new TextEncoder(), out = []; let cur = "", n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 75) { out.push(cur); cur = " "; n = 1; } cur += ch; n += b; }
  return [...out, cur].join("\r\n");
}
export function ics(r, now = Date.now()) {
  const t = Date.parse(r.at), name = `Takarazuka tickets on sale (foreign passport holders): ${r.title}, ${r.venueEn}`;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sumire-techo//overseas//EN", "BEGIN:VEVENT", `UID:overseas-${r.at.slice(0, 10)}-${r.run.start}@sumire-techo`, `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(t)}`, `DTEND:${utc(t + 18e5)}`, `SUMMARY:${esc(name)}`, `DESCRIPTION:${esc("10:00 a.m. Japan time. Date calculated by an unofficial fan site. Please confirm it on the official Takarazuka Revue site.")}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(name)}`, "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
