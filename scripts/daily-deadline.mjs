// LINEに送る係。20分ごとの見回り（news-watch.yml）の中で毎回呼ぶ。いつ・何を送るかの決まりは line-queue.mjs。
// 朝の便を送ったかどうかは data/daily-sent.json、送る前のお知らせは data/line-queue.json に残す。
// 使い方:
//   node scripts/daily-deadline.mjs --dry-run [--at 2026-12-05T08:10]  文面を表示するだけ（送信も記録もしない。時刻は日本時間）
import { readFile, writeFile } from 'node:fs/promises';
import { decide, loadQueue, saveQueue, settle } from './line-queue.mjs';
import { mergePlanned } from './friends-pdf-parse.mjs';
import { addSales } from './next-chance.mjs';
import { getToken, broadcast } from './line-api.mjs';

const SCHEDULE = new URL('../data/schedule.json', import.meta.url);
const SENT = new URL('../data/daily-sent.json', import.meta.url);
const PLAN = new URL('../data/friends-plan.json', import.meta.url);
const EXTRA = new URL('../data/ticket-extra.json', import.meta.url);
const CALENDAR_URL = 'https://dengennavi.github.io/sumire-techo/calendar.html';

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const ai = argv.indexOf('--at');
const now = dryRun && ai >= 0 ? Date.parse(argv[ai + 1] + ':00+09:00') : Date.now();

const readJson = async (url, none) => { try { return JSON.parse(await readFile(url, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return none; throw e; } };
const sent = await readJson(SENT, null);
const events = (await readJson(SCHEDULE, { events: [] })).events;
// 発売日の材料。どちらかが読めない・形が違うときは、その分なしで続ける（朝の便は止めない）
const extraJson = async (url, k) => { try { const l = (await readJson(url, {}))[k]; return Array.isArray(l) ? l : []; } catch (e) { console.log(`::warning::${url.pathname.split('/').pop()} が読めない（${e.message}）`); return []; } };
const [plan, extra] = [await extraJson(PLAN, 'events'), await extraJson(EXTRA, 'shows')];
let sales = [];
for (const make of [() => addSales(mergePlanned(events, plan), extra), () => mergePlanned(events, plan), () => events]) {
  try { sales = make().filter((e) => typeof e.sale === 'string'); break; } catch (e) { console.log(`::warning::発売日をまとめられない（${e.message}）`); }
}
const queue = await loadQueue();
const saveSent = (s) => writeFile(SENT, JSON.stringify(s, null, 1) + '\n');

const msg = decide({ now, queue, sent, events, sales, calendarUrl: CALENDAR_URL });
if (!msg.text) {
  console.log('LINE: ' + msg.skip);
  if (msg.dayDone && !dryRun) {
    await saveQueue({ news: queue.news.filter((n) => !msg.expired.includes(n.id)), attempt: null });
    await saveSent({ lastDate: new Date(now + 9 * 3600e3).toISOString().slice(0, 10), sent: false });
  }
  process.exit(0);
}
console.log(`---\n${msg.text}\n---`);
if (dryRun) process.exit(0);
if (!(await getToken())) { console.log('LINEの鍵が未登録なので送らない（待ち行列に残す）'); process.exit(0); }

// 送る前に記録する。返事が受け取れないまま止まっても、次の回に同じ key で送り直せる
await saveQueue({ ...queue, attempt: msg });
const result = await broadcast(msg.text, msg.key);
const next = settle({ result, msg, queue, sent });
await saveQueue(next.queue);
if (next.sent) await saveSent(next.sent);
if (result !== 'sent') {
  console.error(result === 'quota' ? '今月の通数が足りない。お知らせは残し、明日の朝にもう一度試す' : '次の回（20分後）に送り直す');
  process.exitCode = 1; // 見張り役が知らせる
}
