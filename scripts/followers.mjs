// LINEの友だちの数を読んで表示するだけ（メッセージは送らない）
//   LINE_CHANNEL_ID=... LINE_CHANNEL_SECRET=... node scripts/followers.mjs   本番（GitHub Actions から）
// 数字は前の日までの分（日本時間）。集計が終わっていない日は、その前の日を見る
// OUT_FILE を渡すと「YYYY-MM-DD followers=N blocks=N friends=N」の1行をそのファイルに書く（同じ日の行は置き換える）
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { getToken, line } from './line-api.mjs';

if (!(await getToken())) {
  console.error('LINEの鍵がない（LINE_CHANNEL_ID と LINE_CHANNEL_SECRET）');
  process.exit(1);
}

const jstToday = new Date(Date.now() + 9 * 3600 * 1000);
for (let back = 1; back <= 4; back++) {
  const day = new Date(jstToday.getTime() - back * 86400 * 1000).toISOString().slice(0, 10);
  const ymd = day.replaceAll('-', '');
  const r = await line(`/v2/bot/insight/followers?date=${ymd}`);
  if (r.status !== 'ready') {
    console.log(`${ymd}: まだ集計中（${r.status}）`);
    continue;
  }
  const friends = r.followers - r.blocks;
  console.log(`${ymd} 時点`);
  console.log(`  友だちになった人: ${r.followers}人（ブロックされても減らない数）`);
  console.log(`  ブロックしている人: ${r.blocks}人`);
  console.log(`  ブロックを除いた友だち: ${friends}人`);

  const out = process.env.OUT_FILE;
  if (out) {
    const old = existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean) : [];
    const lines = old.filter((l) => !l.startsWith(day + ' '));
    lines.push(`${day} followers=${r.followers} blocks=${r.blocks} friends=${friends}`);
    lines.sort();
    writeFileSync(out, lines.join('\n') + '\n');
    console.log(`${out} に書いた`);
  }
  process.exit(0);
}
console.error('4日分とも集計中で、数字が出なかった');
process.exit(1);
