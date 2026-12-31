// 宝塚公式ニュースを見に行き、新しいチケット・抽選のお知らせがあれば、送る待ち行列（data/line-queue.json）に入れる。
// LINEに送るのは daily-deadline.mjs（朝に1通へまとめる。急ぐものだけすぐ送る）。
// 使い方:
//   node scripts/watch-news.mjs --seed     今あるお知らせを「既読」にするだけ（送らない）
//   node scripts/watch-news.mjs --dry-run  見つけたお知らせを表示するだけ
//   node scripts/watch-news.mjs            本番（GitHub Actions から20分ごと）
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { NEWS_URL, parseNews, isTicketNews } from './news-parse.mjs';
import { channelOf, parseSchedule, upsert } from './schedule-parse.mjs';
import { enqueue, loadQueue, saveQueue } from './line-queue.mjs';

const STATE = new URL('../data/news-seen.json', import.meta.url);
const SCHEDULE = new URL('../data/schedule.json', import.meta.url);
const UA = { 'User-Agent': 'sumire-techo-news-watch (+https://dengennavi.github.io/sumire-techo/)' };
const args = new Set(process.argv.slice(2));
const seed = args.has('--seed');
const dryRun = args.has('--dry-run');

async function loadSeen() {
  try { return JSON.parse(await readFile(STATE, 'utf8')); } catch { return null; }
}

async function saveSeen(ids, prev) {
  const sorted = [...new Set(ids)].sort();
  // 中身が変わらないときは書かない（20分ごとに動くので、無駄なコミットを出さない）
  if (prev && JSON.stringify(sorted) === JSON.stringify([...new Set(prev)].sort())) return;
  await mkdir(dirname(STATE.pathname), { recursive: true });
  await writeFile(STATE, JSON.stringify({ updated: new Date().toISOString(), seen: sorted }, null, 1) + '\n');
}

const res = await fetch(NEWS_URL, { headers: UA });
if (!res.ok) throw new Error(`news ${res.status}`);
const all = parseNews(await res.text());
if (all.length < 10) throw new Error(`お知らせが${all.length}件しか取れない。公式ページの作りが変わった可能性`);

const state = await loadSeen();
const seen = new Set(state?.seen ?? []);
const fresh = all.filter((it) => !seen.has(it.id) && isTicketNews(it));
console.log(`取得${all.length}件 / 新しいチケットのお知らせ${fresh.length}件`);

await updateSchedule(all);

if (seed || !state) {
  await saveSeen(all.map((it) => it.id));
  console.log('既読として保存（送信なし）');
  process.exit(0);
}

if (fresh.length) {
  for (const it of fresh) console.log(`待ち行列へ: ${it.date} ${it.title}`);
  // 先に待ち行列へ書いてから既読にする（途中で止まっても、お知らせを落とさない）
  if (!dryRun) await saveQueue(enqueue(await loadQueue(), fresh));
}

if (!dryRun) await saveSeen([...seen, ...all.map((it) => it.id)], state.seen);

// 公演カレンダー：チケットのお知らせのうち、まだ日程を取っていないページを取りに行って data/schedule.json に入れる
// （LINEで送るかどうかとは別。送れなかった回でもカレンダーは育つ）
async function updateSchedule(items) {
  let sch;
  try { sch = JSON.parse(await readFile(SCHEDULE, 'utf8')); } catch { sch = { events: [], skipped: [] }; }
  // run（公演期間）を取る前に保存した分は、1回だけ取り直す
  const known = new Set([...sch.events.filter((e) => 'run' in e).map((e) => e.id), ...(sch.skipped ?? [])]);
  const todo = items.filter((it) => isTicketNews(it) && !known.has(it.id));
  let changed = false;
  for (const it of todo) {
    if (!channelOf(it.title)) { sch.skipped = [...new Set([...(sch.skipped ?? []), it.id])].sort(); changed = true; continue; }
    const r = await fetch(it.url, { headers: UA });
    if (!r.ok) { console.error(`日程ページ ${it.id} ${r.status}（次の回でやり直す）`); continue; }
    const ev = parseSchedule(it, await r.text());
    console.log(`日程: ${it.id} ${ev.channel} 申込${ev.apply?.start ?? ''}〜${ev.apply?.end ?? ''} 当落${ev.result ?? '-'} 発売${ev.sale ?? '-'}${ev.missing.length ? ' 取れず:' + ev.missing.join(',') : ''}`);
    sch = upsert(sch, ev);
    changed = true;
    await new Promise((ok) => setTimeout(ok, 1000)); // 公式サイトに負担をかけない
  }
  if (changed && !dryRun) {
    await mkdir(dirname(SCHEDULE.pathname), { recursive: true });
    await writeFile(SCHEDULE, JSON.stringify({ updated: new Date().toISOString(), events: sch.events, skipped: sch.skipped ?? [] }, null, 1) + '\n');
  }
}
