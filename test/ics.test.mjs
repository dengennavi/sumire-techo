// カレンダー登録用ファイル（data/calendar.ics）の作り方を試す
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIcs, fold, TROUPES } from '../scripts/build-ics.mjs';

const now = Date.parse('2026-12-04T00:00:00+09:00');
const news = { id: '/news/x.html', url: 'https://kageki.hankyu.co.jp/news/x.html', troupe: '星組', show: '『大奥』', venue: '東京国際フォーラム ホールC', channel: '友の会 第2抽選',
  apply: { start: '2026-12-04T10:00+09:00', end: '2026-12-05T23:00+09:00' }, result: null, sale: null, run: { start: '2027-02-07', end: '2027-02-19' } };
const plan = { id: 'friends-pdf:a', url: 'https://kageki.hankyu.co.jp/friends/pdf/schedule.pdf', troupe: '月組', show: '『天穹のアルテミス』', venue: '東京宝塚劇場', channel: '友の会 第2抽選',
  apply: { start: '2026-12-11', end: '2026-12-12' }, result: '2026-12-15', sale: null, run: { start: '2027-02-13', end: '2027-03-28' }, planned: true };
const sale = { ...news, id: '/news/y.html', channel: '一般前売', apply: null, sale: '2026-12-13T10:00+09:00' };
const ics = buildIcs([news, plan, sale], now);
const events = ics.split('BEGIN:VEVENT').slice(1).map((b) => b.replace(/\r\n /g, ''));
const ev = (word) => events.find((b) => b.includes(word));

test('行の終わりは CRLF、1行は75バイトまで', () => {
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  for (const l of ics.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
  assert.equal(fold('a'.repeat(80)), 'a'.repeat(75) + '\r\n ' + 'a'.repeat(5));
});

test('時刻つきの締切：日本時間23:00 を UTC で書き、当日の朝8時に通知', () => {
  const b = ev('【締切 23:00まで】星組');
  assert.match(b, /DTSTART:20261205T140000Z/);
  assert.match(b, /TRIGGER:-PT15H0M/); // 23:00 の15時間前＝8:00
});

test('PDF の予定は終日で、朝8時に通知・「予定」と書く', () => {
  const b = ev('【締切】（予定）月組');
  assert.match(b, /DTSTART;VALUE=DATE:20261212/);
  assert.match(b, /DTEND;VALUE=DATE:20261213/);
  assert.match(b, /TRIGGER:PT8H/);
  assert.ok(ev('当落発表（予定）｜月組'));
});

test('一般前売は発売の10分前に通知、申込開始には通知を付けない', () => {
  assert.match(ev('一般前売 発売 10:00〜'), /TRIGGER:-PT0H10M/);
  assert.doesNotMatch(ev('申込開始 10:00〜｜星組'), /VALARM/);
});

test('30日より前の予定は入れない／同じ中身なら同じファイル', () => {
  const old = { ...news, id: '/news/old.html', apply: { start: '2026-10-01T10:00+09:00', end: '2026-10-02T23:00+09:00' } };
  assert.ok(!buildIcs([old], now).includes('BEGIN:VEVENT'));
  assert.equal(buildIcs([sale, plan, news], now), ics); // 並び順が違っても同じ
});

test('全組のファイルの名前は変えない（登録済みの人がいる）／組ごとは名前だけ替わる', () => {
  assert.ok(ics.includes('\r\nX-WR-CALNAME:宝塚 抽選・先行販売（すみれ手帖）\r\n'));
  const hana = buildIcs([news, plan, sale], now, '宝塚 花組の抽選・先行（すみれ手帖）');
  assert.ok(hana.includes('X-WR-CALNAME:宝塚 花組の抽選・先行（すみれ手帖）'));
  assert.equal(hana.replace(/X-WR-CALNAME:.*\r\n/, ''), ics.replace(/X-WR-CALNAME:.*\r\n/, ''));
});

test('組ごとのファイル：その組の予定だけが、全組のファイルと同じ中身で入る', () => {
  const read = (f) => readFileSync(new URL(`../data/${f}.ics`, import.meta.url), 'utf8');
  const blocks = (s) => s.split('BEGIN:VEVENT').slice(1).map((b) => b.split('END:VEVENT')[0]);
  const all = blocks(read('calendar')), title = (b) => b.replace(/\r\n /g, '').match(/SUMMARY:(.*)/)[1];
  for (const [key, troupe] of Object.entries(TROUPES)) {
    const own = blocks(read(`calendar-${key}`));
    assert.deepEqual(own, all.filter((b) => new RegExp(`[｜】）]([花月雪星宙]組・)*${troupe}`).test(title(b))), troupe);
  }
});

test('calendar.html の選ぶ所が、全組と5組のファイルを指す', () => {
  const html = readFileSync(new URL('../calendar.html', import.meta.url), 'utf8');
  const got = [...html.matchAll(/data-f="([^"]+)" aria-pressed="(true|false)">([^<]+)</g)].map((m) => m.slice(1).join('|'));
  assert.deepEqual(got, ['calendar|true|全部の組', ...Object.entries(TROUPES).map(([k, t]) => `calendar-${k}|false|${t}`)]);
});

test('予定0件でも決まりに合う形：VTIMEZONE を1つ入れる。予定があれば入れない', () => {
  const none = buildIcs([], now);
  assert.match(none, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Tokyo\r\nBEGIN:STANDARD\r\nDTSTART:19700101T000000\r\nTZOFFSETFROM:\+0900\r\nTZOFFSETTO:\+0900\r\nTZNAME:JST\r\nEND:STANDARD\r\nEND:VTIMEZONE\r\nEND:VCALENDAR/);
  assert.ok(!ics.includes('VTIMEZONE'));
});

test('組名が無くても null と書かない。2組の予定は両方の名前', () => {
  const one = (o) => buildIcs([{ ...news, ...o }], now).replace(/\r\n /g, '');
  assert.ok(!one({ troupe: null, title: '『大奥』' }).includes('null'));
  assert.match(one({ troupe: '花組', title: '花組・月組『大奥』' }), /花組・月組『大奥』/);
});

test('手で確かめた時刻が付いても UID は同じ（登録済みの人に二重に見えない）', async () => {
  const { addSales } = await import('../scripts/next-chance.mjs');
  const p = { ...plan, id: 'friends-pdf:s', channel: '一般前売', apply: null, result: null, sale: '2027-01-17' };
  const x = { troupe: p.troupe, show: p.show, venue: p.venue, run: p.run, sale: '2027-01-17T10:00+09:00', seller: 'web', source: 'https://kageki.hankyu.co.jp/revue/x.html' };
  const uid = (s) => s.match(/UID:.*/g), a = buildIcs([p], now), b = buildIcs(addSales([p], [x]), now);
  assert.deepEqual(uid(a), uid(b));
  assert.match(b, /DTSTART:20270117T010000Z/);
  assert.ok(!b.includes('予定）'));
});
