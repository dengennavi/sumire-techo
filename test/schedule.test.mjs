import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSchedule, channelOf, toIso, deadlinesOn, upsert, jstDate, resaleWindow, troupesOf, troupeName } from '../scripts/schedule-parse.mjs';

// 公式ページの作りを最小限まねた見本（本文の書き方は実際のページに合わせている）
const page = (body) => `<html><body><nav>ニュース</nav><p>Tweet</p><div class="txt">${body}</div><footer><p>サイトマップ</p></footer></body></html>`;

const tomo = {
  id: '/news/20261202_004.html', url: 'https://kageki.hankyu.co.jp/news/20261202_004.html', date: '2026.12.02',
  title: '＜宝塚友の会 チケット先行販売「第1抽選方式」＞月組 東京宝塚劇場公演『天穹のアルテミス』『Belle Époque』',
};
const tomoHtml = page('<p>月組　東京宝塚劇場公演</p><p>公演期間：2027年2月13日（土）～3月28日（日）<br>申込期間：2026年12月5日（土）10:00～12月6日（日）23:00</p>');

const idplus = {
  id: '/news/20261201_001.html', url: 'https://kageki.hankyu.co.jp/news/20261201_001.html', date: '2026.12.01',
  title: '＜宝塚歌劇共通ID＋ チケット先行販売＞宙組 宝塚大劇場公演『The London Way』『Ivresse Vague』',
};
const idplusHtml = page('<dl><dt>申込期間</dt><dd>12月15日（火）10:00～12月16日（水）23:00</dd><dt>照会期間</dt><dd>12月19日（土）10:00～</dd></dl>');

const general = {
  id: '/news/20261120_001.html', url: 'https://kageki.hankyu.co.jp/news/20261120_001.html', date: '2026.11.20',
  title: '＜一般前売＞月組 宝塚大劇場公演『天穹のアルテミス』『Belle Époque』',
};
const generalHtml = page('<p>月組　宝塚大劇場公演『天穹のアルテミス』（2026年12月12日〜2027年1月24日）の前売券は、11月21日（土）10時より販売を開始いたします。</p>');

test('友の会：申込の開始と締切だけ取る（当落・入金は取らない）', () => {
  const ev = parseSchedule(tomo, tomoHtml);
  assert.equal(ev.channel, '友の会 第1抽選');
  assert.equal(ev.troupe, '月組');
  assert.equal(ev.venue, '東京宝塚劇場');
  assert.equal(ev.show, '『天穹のアルテミス』『Belle Époque』');
  assert.deepEqual(ev.apply, { start: '2026-12-05T10:00+09:00', end: '2026-12-06T23:00+09:00' });
  assert.equal(ev.result, null);
  assert.deepEqual(ev.missing, []);
});

test('共通ID＋：年が無くてもお知らせの年で補い、照会開始を当落にする', () => {
  const ev = parseSchedule(idplus, idplusHtml);
  assert.deepEqual(ev.apply, { start: '2026-12-15T10:00+09:00', end: '2026-12-16T23:00+09:00' });
  assert.equal(ev.result, '2026-12-19T10:00+09:00');
});

test('一般前売：文中の販売開始を取る', () => {
  const ev = parseSchedule(general, generalHtml);
  assert.equal(ev.sale, '2026-11-21T10:00+09:00');
  assert.equal(ev.apply, null);
});

test('日付が書いていなければ空のまま、missing に残す（推測しない）', () => {
  const ev = parseSchedule(tomo, page('<p>詳細は後日お知らせします。</p>'));
  assert.equal(ev.apply, null);
  assert.deepEqual(ev.missing, ['run', 'applyStart', 'applyEnd']);
});

test('（追）や案内だけのお知らせは対象外', () => {
  assert.equal(channelOf('（追）＜一般前売＞雪組 東京国際フォーラム ホールC公演『Monte-Cristo』'), null);
  assert.equal(channelOf('宝塚友の会「チケット先行販売のお知らせ」について'), null);
  assert.equal(parseSchedule({ ...tomo, title: '（追）' + tomo.title }, tomoHtml), null);
});

test('年をまたぐ：12月のお知らせの「1月」は翌年', () => {
  assert.equal(toIso('1月8日（金）10:00', 2026, 12), '2027-01-08T10:00+09:00');
  assert.equal(toIso('12月8日（火）', 2026, 12), '2026-12-08');
});

test('今日が締切のものだけを選ぶ', () => {
  const evs = [parseSchedule(tomo, tomoHtml), parseSchedule(idplus, idplusHtml)];
  assert.equal(deadlinesOn('2026-12-05', evs).length, 0); // 12/5 は開始だけ
  assert.equal(deadlinesOn('2026-12-06', evs).length, 1);
  assert.equal(deadlinesOn('2026-12-16', evs).length, 1);
});

test('同じお知らせは上書きして重複させない', () => {
  let s = { events: [] };
  s = upsert(s, parseSchedule(tomo, tomoHtml));
  s = upsert(s, parseSchedule(tomo, tomoHtml));
  assert.equal(s.events.length, 1);
});

test('日本時間の日付：UTC 23:30 は翌日', () => {
  assert.equal(jstDate(new Date('2026-12-04T23:30:00Z')), '2026-12-05');
});

test('公演期間：見出しの行から取る（年が無い終わりは始まりの年）', () => {
  const ev = parseSchedule(tomo, tomoHtml);
  assert.deepEqual(ev.run, { start: '2027-02-13', end: '2027-03-28' });
});

test('公演期間：一般前売は本文中の（〜）から取る', () => {
  const ev = parseSchedule(general, generalHtml);
  assert.deepEqual(ev.run, { start: '2026-12-12', end: '2027-01-24' });
});

test('公演期間：年が無い終わりの月が始まりより前なら翌年', () => {
  const ev = parseSchedule(idplus, page('<p>公演期間：12月19日（土）〜2月7日（日）</p><dl><dt>申込期間</dt><dd>11月6日（金）10:00～11月7日（土）23:00</dd></dl>'));
  assert.deepEqual(ev.run, { start: '2026-12-19', end: '2027-02-07' });
});

test('公式リセール：一般前売開始日の3日後から、公演最終日の前日まで。発売日が無ければ出さない', () => {
  assert.deepEqual(resaleWindow(parseSchedule(general, generalHtml)), { start: '2026-11-24', end: '2027-01-23' });
  assert.equal(resaleWindow(parseSchedule(tomo, tomoHtml)), null);
});

test('文化祭：組の無い題名でも null にせず、友の会PDFの予定と二重にならない', async () => {
  const { mergePlanned } = await import('../scripts/friends-pdf-parse.mjs');
  const plan = { id: 'pdf', troupe: '宝塚音楽学校', venue: '宝塚バウホール', show: '『宝塚音楽学校 第113期生 文化祭』', channel: '友の会 抽選', apply: { start: '2027-01-09', end: '2027-01-10' }, result: '2027-01-13', sale: null, planned: true };
  const body = page('<p>宝塚バウホール</p><p>申込期間：2027年1月9日（土）10:00～1月10日（日）23:00</p>');
  for (const t of ['宝塚バウホール公演『宝塚音楽学校 第113期生 文化祭』', '『宝塚音楽学校 第113期生 文化祭』', '宝塚音楽学校 第113期生 文化祭']) {
    const ev = parseSchedule({ ...tomo, date: '2027.01.06', title: '＜宝塚友の会 チケット先行販売「抽選方式」＞' + t }, body);
    assert.equal(ev.troupe, '宝塚音楽学校', t);
    assert.deepEqual(mergePlanned([ev], [plan]).map((e) => [e.id, e.result]), [[ev.id, '2027-01-13']], t);
  }
});

test('組の名前：2組の題名は両方、演目名の中は見ない、無ければ空', () => {
  assert.deepEqual(troupesOf({ troupe: '花組', title: '花組・月組『A』' }), ['花組', '月組']);
  assert.deepEqual(troupesOf({ troupe: '花組', title: '花組『月組の歌』' }), ['花組']);
  assert.deepEqual(troupesOf({ troupe: '花組・月組' }), ['花組', '月組']);
  assert.equal(troupeName({ troupe: null, title: '『A』' }), '');
  assert.equal(troupeName({ troupe: '宝塚音楽学校' }), '宝塚音楽学校');
});
