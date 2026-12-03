// 毎朝、今日が申込締切のものだけを1通にまとめてLINEで送る（無い日は送らない）。
// GitHubの定時実行は当てにならないので、20分ごとの見回り（news-watch.yml）の中で毎回呼ぶ。
// 日本時間 8:00〜21:59 に初めて呼ばれたときに1回だけ判定し、data/daily-sent.json に日付を残す。
// 使い方:
//   node scripts/daily-deadline.mjs --dry-run [--date 2026-12-05]  文面を表示するだけ（記録もしない）
import { readFile, writeFile } from 'node:fs/promises';
import { buildDeadlineMessage, jstDate } from './schedule-parse.mjs';
import { getToken, broadcast } from './line-api.mjs';

const SCHEDULE = new URL('../data/schedule.json', import.meta.url);
const SENT = new URL('../data/daily-sent.json', import.meta.url);
const CALENDAR_URL = 'https://dengennavi.github.io/sumire-techo/calendar.html';

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const di = argv.indexOf('--date');
const today = di >= 0 ? argv[di + 1] : jstDate();
const hour = new Date(Date.now() + 9 * 3600e3).getUTCHours();

if (!dryRun) {
  if (hour < 8 || hour >= 22) { console.log(`締切のお知らせ: 時間外（${hour}時）`); process.exit(0); }
  let last = null;
  try { last = JSON.parse(await readFile(SENT, 'utf8')).lastDate; } catch {}
  if (last === today) process.exit(0);
}

let events = [];
try { events = JSON.parse(await readFile(SCHEDULE, 'utf8')).events; } catch {}
const text = buildDeadlineMessage(today, events, CALENDAR_URL);
console.log(text ? `---\n${text}\n---` : `締切のお知らせ: ${today} は締切なし（送らない）`);
if (dryRun) process.exit(0);

if (text) {
  if (!(await getToken())) { console.log('LINEの鍵が未登録なので送らない'); process.exit(0); }
  try {
    await broadcast(text);
  } catch (e) {
    // 上限超えなどで送れなくても、20分ごとに送り直さないよう「済」にする
    console.error('送信できなかった: ' + e.message);
    process.exitCode = 1;
  }
}
await writeFile(SENT, JSON.stringify({ lastDate: today, sent: !!text }, null, 1) + '\n');
