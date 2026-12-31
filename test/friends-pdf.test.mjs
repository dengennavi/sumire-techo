// 友の会PDF（2026.12.1版）の1ページ目から取った文字の一覧で、日程の取り出しを試す
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFriendsPdf, mergePlanned } from '../scripts/friends-pdf-parse.mjs';

const items = JSON.parse(readFileSync(new URL('./fixtures/friends-pdf-2026-12-01.json', import.meta.url), 'utf8'));
const r = parseFriendsPdf(items);
const find = (venue, troupe, channel) => r.events.find((e) => e.venue === venue && e.troupe === troupe && e.channel === channel);

test('発行日と件数（16公演・38件）', () => {
  assert.equal(r.issued, '2026-12-01');
  assert.equal(r.events.length, 38);
  assert.equal(new Set(r.events.map((e) => e.venue + e.troupe + e.show)).size, 16);
});

test('東京宝塚劇場 月組：第1〜第3抽選と一般前売（年をまたぐ）', () => {
  const e2 = find('東京宝塚劇場', '月組', '友の会 第2抽選');
  assert.deepEqual(e2.apply, { start: '2026-12-11', end: '2026-12-12' });
  assert.equal(e2.result, '2026-12-15');
  assert.equal(e2.show, '『天穹のアルテミス』『Belle Époque』');
  assert.deepEqual(e2.run, { start: '2027-02-13', end: '2027-03-28' });
  assert.equal(find('東京宝塚劇場', '月組', '友の会 第3抽選').apply.start, '2026-12-16');
  assert.equal(find('東京宝塚劇場', '月組', '一般前売').sale, '2027-01-17');
  assert.equal(e2.planned, true);
});

test('第3抽選の欄が文章の公演（東京国際フォーラム 星組）は第2抽選までと一般前売', () => {
  assert.equal(find('東京国際フォーラム', '星組', '友の会 第2抽選').apply.start, '2026-12-04');
  assert.equal(find('東京国際フォーラム', '星組', '一般前売').sale, '2026-12-13');
  assert.equal(find('東京国際フォーラム', '星組', '友の会 第3抽選'), undefined);
});

test('1回だけの公演は「抽選」、数字が1文字ずつ分かれていても読む', () => {
  const h = find('梅田芸術劇場シアター･ドラマシティ', '星組', '友の会 抽選');
  assert.deepEqual(h.apply, { start: '2026-12-12', end: '2026-12-13' });
  assert.equal(h.show, '『I am Heathcliff』');
  const m = find('梅田芸術劇場メインホール', '花組', '友の会 抽選'); // 「3 / 2 0」
  assert.deepEqual(m.apply, { start: '2027-03-20', end: '2027-03-21' });
  const t = find('宝塚ホテル', '宙組', '友の会 抽選'); // 「1」「/」「2」が別々
  assert.deepEqual(t.apply, { start: '2027-01-02', end: '2027-01-03' });
  assert.equal(t.result, '2027-01-06');
  assert.deepEqual(t.run, { start: '2027-02-09', end: '2027-02-09' });
});

test('一般前売が「なし」の公演は一般前売を作らない', () => {
  assert.equal(find('日経ホール', '花組', '一般前売'), undefined);
  assert.ok(find('日経ホール', '花組', '友の会 抽選'));
});

test('表の形が変わって読めないときは推測せずに止める', () => {
  // 「〜」を1つ消すと、申込・結果照会の並びが崩れる
  const i = items.findIndex((o) => o.s.trim() === '〜' && o.x > 290 && o.x < 310 && o.y > 280 && o.y < 295);
  assert.ok(i >= 0);
  assert.throws(() => parseFriendsPdf(items.filter((_, k) => k !== i)), /日付の並びが読めない/);
  assert.throws(() => parseFriendsPdf(items.filter((o) => !/^▼/.test(o.s))), /会場の見出し/);
});

test('ニュースから取った正式な日程と同じ回は、PDF の予定を出さない', () => {
  const news = [
    { troupe: '星組', venue: '東京国際フォーラム ホールC', channel: '友の会 第2抽選', apply: { start: '2026-12-04T10:00+09:00', end: '2026-12-05T23:00+09:00' }, sale: null },
    { troupe: '月組', venue: '東京宝塚劇場', channel: '友の会 第1抽選', apply: { start: '2026-12-05T10:00+09:00', end: '2026-12-06T23:00+09:00' }, sale: null },
  ];
  const all = mergePlanned(news, r.events);
  assert.equal(all.length, 2 + 38 - 2);
  assert.ok(all.some((e) => e.planned && e.troupe === '月組' && e.channel === '友の会 第2抽選'));
  assert.ok(!all.some((e) => e.planned && e.troupe === '星組' && e.apply?.start === '2026-12-04'));
  // 当落の日は PDF から補う
  const star = all.find((e) => e.troupe === '星組' && e.apply?.start?.startsWith('2026-12-04'));
  assert.equal(star.result, '2026-12-08');
  assert.equal(star.resultFrom, 'friends-pdf');
  assert.equal(news[0].result, undefined); // 元のデータは変えない
});

test('会場のないニュース（トークイベント）と PDF の予定を二重に出さない', () => {
  const news = { troupe: '宙組', venue: null, show: '『トークスペシャルin宝塚』', channel: '友の会 先行', apply: { start: '2027-01-02T10:00+09:00', end: '2027-01-03T23:00+09:00' }, result: null, sale: null, run: null };
  const plan = { troupe: '宙組', venue: '宝塚ホテル', show: '『トークスペシャル in 宝塚』宙組', channel: '友の会 抽選', apply: { start: '2027-01-02', end: '2027-01-03' }, result: '2027-01-06', sale: null, run: { start: '2027-02-09', end: '2027-02-09' }, planned: true };
  const m = mergePlanned([news], [plan]);
  assert.equal(m.length, 1);
  assert.equal(m[0].apply.end, '2027-01-03T23:00+09:00');
  assert.equal(m[0].venue, '宝塚ホテル');
  assert.equal(m[0].result, '2027-01-06');
  // 別の演目・別の組・同じ日の候補が2つあるときは、まとめない
  assert.equal(mergePlanned([news], [{ ...plan, show: '『別の催し』' }]).length, 2);
  assert.equal(mergePlanned([news], [{ ...plan, troupe: '月組' }]).length, 2);
  assert.equal(mergePlanned([news], [plan, { ...plan, venue: '別会場' }]).length, 3);
});
