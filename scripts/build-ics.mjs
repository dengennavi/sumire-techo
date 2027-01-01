// カレンダーアプリに登録できる iCalendar ファイル（data/calendar.ics）を作る。
// 中身は calendar.html と同じ：公式ニュースの日程（data/schedule.json）＋ 友の会の公式スケジュールPDFの「予定」（data/friends-plan.json）
// ＋ 公式のチケットページで手で確かめた一般前売日（data/ticket-extra.json）。
// 20分ごとの見回り（news-watch.yml）の中で毎回呼ぶ。中身が変わらないときは書かない。
// 通知（VALARM）：申込締切は当日の朝8時、一般前売は発売の10分前（時刻が無い回は当日の朝8時）、当落は発表の時刻。
//   ※購読したカレンダーで通知が鳴るかは、アプリの設定による（iPhone の「通知を削除」など）
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { mergePlanned } from './friends-pdf-parse.mjs';
import { addSales } from './next-chance.mjs';
import { troupeName, troupesOf } from './schedule-parse.mjs';

const OUT = new URL('../data/calendar.ics', import.meta.url);
const CAL_PAGE = 'https://dengennavi.github.io/sumire-techo/calendar.html';
// 組ごとのファイル（data/calendar-hana.ics など）。2組以上の予定は、それぞれの組に入る。5組以外（音楽学校など）は全組のファイルだけに入る
export const TROUPES = { hana: '花組', tsuki: '月組', yuki: '雪組', hoshi: '星組', sora: '宙組' };
const KEEP_DAYS = 30; // これより前に終わった予定は入れない

const pad = (n) => String(n).padStart(2, '0');
// "2026-12-05T23:00+09:00" → "20261205T140000Z"
const utc = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; };
const ymd = (s) => s.slice(0, 10).replace(/-/g, '');
const nextDay = (s) => new Date(Date.parse(s.slice(0, 10) + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// 期間の書き方 "-PT14H30M"
const dur = (ms) => { const neg = ms < 0; ms = Math.abs(ms); const m = Math.round(ms / 60e3); return `${neg ? '-' : ''}PT${Math.floor(m / 60)}H${m % 60}M`; };

// 1行75バイトを超えたら折り返す（RFC 5545 3.1。UTF-8 の文字の途中では切らない）
export function fold(line) {
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

// 1つの予定 → VEVENT の行。at は "YYYY-MM-DD"（時刻なし＝終日）か "YYYY-MM-DDTHH:MM+09:00"
function vevent({ uid, at, summary, desc, url, alarm, stamp }) {
  const L = ['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`];
  const timed = at.length > 10;
  let startMs;
  if (timed) {
    startMs = Date.parse(at);
    L.push(`DTSTART:${utc(startMs)}`, `DTEND:${utc(startMs + 30 * 60e3)}`);
  } else {
    L.push(`DTSTART;VALUE=DATE:${ymd(at)}`, `DTEND;VALUE=DATE:${nextDay(at)}`, 'TRANSP:TRANSPARENT');
  }
  L.push(`SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(desc)}`);
  if (url) L.push(`URL:${url}`);
  if (alarm) {
    // alarm: 'morning'＝当日の朝8時（日本時間）／数値＝開始からの分（-10 なら10分前）
    let trig;
    if (alarm === 'morning') {
      trig = timed ? dur(Date.parse(at.slice(0, 10) + 'T08:00+09:00') - startMs) : 'PT8H';
      if (timed && Date.parse(at.slice(0, 10) + 'T08:00+09:00') > startMs) trig = '-PT1H0M'; // 8時より前の締切は1時間前
    } else trig = dur(alarm * 60e3);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(summary)}`, `TRIGGER:${trig}`, 'END:VALARM');
  }
  L.push('END:VEVENT');
  return L;
}

export function buildIcs(events, nowMs, name = '宝塚 抽選・先行販売（すみれ手帖）') {
  const from = new Date(nowMs - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const stamp = '20261204T000000Z'; // 中身が同じなら同じファイルになるよう固定（DTSTAMP は必須）
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//sumire-techo//takarazuka-calendar//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Asia/Tokyo',
    `X-WR-CALDESC:${esc('宝塚友の会・共通ID＋・一般前売の申込開始・締切・当落。非公式のまとめです。申込の前に必ず公式ページでご確認ください。 ' + CAL_PAGE)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
  ];
  const sorted = [...events].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const e of sorted) {
    const name = `${troupeName(e)}${e.show ?? e.title ?? ''}`;
    const note = (e.conflict ? '\n※公式の案内で発売日が分かれています。早い方の日を載せています。公式でご確認ください。' : '')
      + (e.planned ? `\n※友の会の公式スケジュール（PDF）からの予定です。ここでは日付だけを載せています。時刻は${e.sale ? '公演のチケットページ' : '公式スケジュールの公演ごとのページ'}か、公式ニュースでご確認ください。`
        : e.fromPage && e.sale.length === 10 ? '\n※時刻は公式のチケットページでご確認ください。' : '');
    const desc = `${e.channel}${e.venue ? '・' + e.venue : ''}\n${e.run ? `公演 ${e.run.start}〜${e.run.end}\n` : ''}公式: ${e.url}${note}\n\nすみれ手帖（非公式）${CAL_PAGE}`;
    const time = (at, suffix) => (at.length > 10 ? ` ${at.slice(11, 16)}${suffix}` : '');
    const plan = e.planned ? '（予定）' : '';
    const items = [];
    if (e.apply?.start) items.push({ k: 'start', at: e.apply.start, summary: `申込開始${time(e.apply.start, '〜')}${plan}｜${name} ${e.channel}` });
    if (e.apply?.end) items.push({ k: 'end', at: e.apply.end, summary: `【締切${time(e.apply.end, 'まで')}】${plan}${name} ${e.channel}`, alarm: 'morning' });
    if (e.result) items.push({ k: 'result', at: e.result, summary: `当落発表${plan}｜${name} ${e.channel}`, alarm: e.result.length > 10 ? 0 : null });
    if (e.sale) items.push({ k: 'sale', at: e.sale, summary: `一般前売 発売${time(e.sale, '〜')}${plan}｜${name}`, alarm: e.sale.length > 10 ? -10 : 'morning' });
    for (const it of items) {
      if (it.at.slice(0, 10) < from) continue;
      const uid = createHash('sha1').update(`${e.id}|${it.k}`).digest('hex').slice(0, 20) + '@sumire-techo';
      lines.push(...vevent({ uid, at: it.at, summary: it.summary, desc, url: e.url, alarm: it.alarm ?? null, stamp }));
    }
  }
  // 予定が0件でも、部品が1つは要る（RFC 5545 3.6）。日本時間の決まりだけを入れる
  if (!lines.includes('BEGIN:VEVENT')) lines.push('BEGIN:VTIMEZONE', 'TZID:Asia/Tokyo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:JST', 'END:STANDARD', 'END:VTIMEZONE');
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sch = JSON.parse(await readFile(new URL('../data/schedule.json', import.meta.url), 'utf8'));
  let planned = [];
  try { planned = JSON.parse(await readFile(new URL('../data/friends-plan.json', import.meta.url), 'utf8')).events ?? []; } catch {}
  let extra = [];
  try { extra = JSON.parse(await readFile(new URL('../data/ticket-extra.json', import.meta.url), 'utf8')).shows ?? []; } catch (e) { console.log(`::warning::ticket-extra.json が読めないので、手で確かめた発売日なしで作る（${e.message}）`); }
  const all = addSales(mergePlanned(sch.events, planned), extra), now = Date.now();
  const save = async (url, ics) => {
    let prev = '';
    try { prev = await readFile(url, 'utf8'); } catch {}
    if (prev !== ics) { await writeFile(url, ics); console.log(`カレンダー登録用ファイルを更新：${url.pathname.split('/').pop()}（予定 ${ics.split('BEGIN:VEVENT').length - 1} 件）`); }
  };
  await save(OUT, buildIcs(all, now));
  for (const [key, troupe] of Object.entries(TROUPES)) {
    await save(new URL(`../data/calendar-${key}.ics`, import.meta.url), buildIcs(all.filter((e) => troupesOf(e).includes(troupe)), now, `宝塚 ${troupe}の抽選・先行（すみれ手帖）`));
  }
}
