// LINEの友だちの数を読んで表示するだけ（メッセージは送らない）
//   LINE_CHANNEL_ID=... LINE_CHANNEL_SECRET=... node scripts/followers.mjs   本番（GitHub Actions から手動で）
// 数字は前の日までの分（日本時間）。集計が終わっていない日は、その前の日を見る
import { getToken, line } from './line-api.mjs';

if (!(await getToken())) {
  console.error('LINEの鍵がない（LINE_CHANNEL_ID と LINE_CHANNEL_SECRET）');
  process.exit(1);
}

const jstToday = new Date(Date.now() + 9 * 3600 * 1000);
for (let back = 1; back <= 4; back++) {
  const d = new Date(jstToday.getTime() - back * 86400 * 1000);
  const ymd = d.toISOString().slice(0, 10).replaceAll('-', '');
  const r = await line(`/v2/bot/insight/followers?date=${ymd}`);
  if (r.status !== 'ready') {
    console.log(`${ymd}: まだ集計中（${r.status}）`);
    continue;
  }
  console.log(`${ymd} 時点`);
  console.log(`  友だちになった人: ${r.followers}人（ブロックされても減らない数）`);
  console.log(`  ブロックしている人: ${r.blocks}人`);
  console.log(`  ブロックを除いた友だち: ${r.followers - r.blocks}人`);
  process.exit(0);
}
console.log('4日分とも集計中で、数字が出なかった');
