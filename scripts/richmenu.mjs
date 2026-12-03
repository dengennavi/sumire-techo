// LINEのリッチメニュー（トーク画面下のボタン）を作って、友だち全員の既定にする。
// 押すとサイトが開くだけなので、通数は使わない。画像は assets/richmenu.png（assets/richmenu.html を 2500x843 で撮ったもの）。
// 使い方:
//   node scripts/richmenu.mjs --dry-run   中身の確認だけ（LINEには何もしない）
//   LINE_CHANNEL_ID=... LINE_CHANNEL_SECRET=... node scripts/richmenu.mjs   本番（GitHub Actions から手動で）
// 画像は差し替えられない仕様なので、変えるときは新しく作り直し、古いものは消す。
import { readFile } from 'node:fs/promises';
import { getToken, line } from './line-api.mjs';

const SITE = 'https://dengennavi.github.io/sumire-techo/';
const W = 2500, H = 843;
const cols = [0, 833, 1667, W];
const links = [
  ['抽選カレンダー', SITE + 'calendar.html'],
  ['タカラット試算', SITE + '#calc'],
  ['はじめての観劇', SITE + '#guide'],
];
const menu = {
  size: { width: W, height: H },
  selected: true,
  name: 'すみれ手帖 メニュー 2026-12',
  chatBarText: 'メニュー',
  areas: links.map(([label, uri], i) => ({
    bounds: { x: cols[i], y: 0, width: cols[i + 1] - cols[i], height: H },
    action: { type: 'uri', label, uri },
  })),
};

const png = await readFile(new URL('../assets/richmenu.png', import.meta.url));
const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
if (w !== W || h !== H) throw new Error(`画像の大きさが ${w}x${h}（${W}x${H} が必要）`);
if (png.length > 1024 * 1024) throw new Error(`画像が1MBを超えている（${png.length}バイト）`);
console.log(JSON.stringify(menu, null, 1));
console.log(`画像 ${w}x${h} ${png.length}バイト`);
if (process.argv.includes('--dry-run')) process.exit(0);

if (!(await getToken())) throw new Error('LINEの鍵が無い');
await line('/v2/bot/richmenu/validate', { method: 'POST', body: JSON.stringify(menu) });
const before = (await line('/v2/bot/richmenu/list')).richmenus ?? [];
const { richMenuId } = await line('/v2/bot/richmenu', { method: 'POST', body: JSON.stringify(menu) });
console.log('作成: ' + richMenuId);

const token = await getToken();
const up = await fetch(`https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, {
  method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' }, body: png,
});
if (!up.ok) throw new Error(`画像のアップロード ${up.status}: ${await up.text()}`);
console.log('画像をアップロードした');

await line(`/v2/bot/user/all/richmenu/${richMenuId}`, { method: 'POST' });
console.log('友だち全員の既定にした');

// 以前このスクリプトで作ったものは消す（1つだけ残す）
for (const m of before) {
  await line(`/v2/bot/richmenu/${m.richMenuId}`, { method: 'DELETE' });
  console.log('古いメニューを削除: ' + m.richMenuId);
}
const { richMenuId: now } = await line('/v2/bot/user/all/richmenu');
console.log(now === richMenuId ? '確認OK：既定のメニューが新しいものになっている' : `確認NG：既定が ${now}`);
if (now !== richMenuId) process.exitCode = 1;
