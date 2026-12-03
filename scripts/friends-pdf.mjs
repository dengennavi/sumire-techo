// 宝塚友の会の「チケット先行販売のお知らせ」PDF を見に行き、変わっていたら日程を取り出して data/friends-plan.json に保存する。
// 20分ごとの見回り（news-watch.yml）の中で毎回呼ぶ。ETag を付けて問い合わせるので、変わっていなければ中身は届かない（304）。
// 使い方:
//   node scripts/friends-pdf.mjs                本番
//   node scripts/friends-pdf.mjs --file x.pdf   手元の PDF で試す（表示だけ・保存しない）
//   node scripts/friends-pdf.mjs --items x.pdf  テスト用に、文字の一覧を JSON で出す
import { readFile, writeFile } from 'node:fs/promises';
import { parseFriendsPdf, PDF_URL } from './friends-pdf-parse.mjs';

const OUT = new URL('../data/friends-plan.json', import.meta.url);
const UA = { 'User-Agent': 'sumire-techo-news-watch (+https://dengennavi.github.io/sumire-techo/)' };

export async function extractItems(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const H = page.getViewport({ scale: 1 }).height;
  const tc = await page.getTextContent();
  const r1 = (n) => Math.round(n * 10) / 10;
  return tc.items.filter((o) => o.str && o.str.trim()).map((o) => ({
    s: o.str, x: r1(o.transform[4]), y: r1(H - o.transform[5]), w: r1(o.width), h: r1(Math.abs(o.transform[3])),
  }));
}

const argv = process.argv.slice(2);
const fi = argv.indexOf('--file');
const ii = argv.indexOf('--items');
if (ii >= 0) {
  console.log(JSON.stringify(await extractItems(await readFile(argv[ii + 1]))));
} else if (fi >= 0) {
  const r = parseFriendsPdf(await extractItems(await readFile(argv[fi + 1])));
  console.log(`発行 ${r.issued}`);
  for (const e of r.events) console.log(`${e.venue} ${e.troupe} ${e.show} ${e.channel} 申込${e.apply?.start ?? ''}〜${e.apply?.end ?? ''} 結果${e.result ?? '-'} 発売${e.sale ?? '-'}（公演 ${e.run.start}〜${e.run.end}）`);
} else {
  let prev = {};
  try { prev = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
  const headers = { ...UA };
  if (prev.etag) headers['If-None-Match'] = prev.etag;
  const res = await fetch(PDF_URL, { headers });
  if (res.status === 304) process.exit(0);
  if (!res.ok) { console.error(`友の会PDF: ${res.status}（次の回でやり直す）`); process.exit(0); }
  const etag = res.headers.get('etag') ?? '';
  if (etag && etag === prev.badEtag) process.exit(0); // 読めなかった版は、変わるまで取り直さない（知らせは1回だけ）
  try {
    const r = parseFriendsPdf(await extractItems(Buffer.from(await res.arrayBuffer())));
    if (r.events.length < 3) throw new Error(`取れた日程が少ない（${r.events.length}件）`);
    await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), etag, issued: r.issued, source: PDF_URL, events: r.events }, null, 1) + '\n');
    console.log(`友の会PDF: ${r.issued} 版から ${r.events.length} 件の日程を保存`);
  } catch (e) {
    // 表の形が変わったなど。前の内容は残し、この版は読めなかったと記録して、見回りの回を「失敗」にする（見張り役が知らせる）
    console.error(`::warning::友の会PDFの日程を読めなかった: ${e.message}`);
    await writeFile(OUT, JSON.stringify({ ...prev, badEtag: etag }, null, 1) + '\n');
    process.exitCode = 1;
  }
}
