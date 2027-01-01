import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, settle, enqueue, retryKey, buildDigest } from '../scripts/line-queue.mjs';
import { resultOf } from '../scripts/line-api.mjs';

const at = (s) => Date.parse(s + ':00+09:00');
const ev = (id, o) => ({ id, url: 'https://x' + id, title: 't' + id, troupe: '月組', show: `『${id}』`, channel: '友の会 第1抽選', apply: null, sale: null, ...o });
const apply = (a, b) => ({ start: `${a}T10:00+09:00`, end: `${b}T23:00+09:00` });
const item = (id) => ({ id, url: 'https://x' + id, date: '2027.01.01', title: 't' + id });
const run = (time, o) => decide({ now: at(time), queue: { news: [], attempt: null }, sent: { lastDate: null }, events: [], calendarUrl: 'https://cal', ...o });
const q = (...ids) => ({ news: ids.map(item), attempt: null });

test('朝の便：締切と新しいお知らせを1通にまとめ、同じ公演を二度書かない', () => {
  const events = [ev('a', { apply: apply('2027-01-04', '2027-01-05') }), ev('b', { apply: apply('2027-01-08', '2027-01-09') })];
  const m = run('2027-01-05T08:10', { queue: q('a', 'b'), events });
  assert.equal(m.text.split('『a』').length, 2);
  assert.match(m.text, /1\/5（火）[\s\S]*今日が申込締切[\s\S]*23:00まで[\s\S]*友の会のマイページ[\s\S]*新しいチケット[\s\S]*申込 1\/8（金）10:00〜1\/9（土）23:00/);
  assert.deepEqual(m.ids.sort(), ['a', 'b']);
});

test('何も無い日・時間外は送らない', () => {
  assert.equal(run('2027-01-05T08:10').dayDone, true);
  assert.ok(run('2027-01-05T07:59', { queue: q('a') }).skip);
  assert.ok(run('2027-01-05T22:00', { queue: q('a') }).skip);
});

test('朝の便のあとに出たお知らせは翌朝へ。翌朝では間に合わないものだけすぐ送る', () => {
  const sent = { lastDate: '2027-01-05' };
  const far = [ev('a', { apply: apply('2027-01-06', '2027-01-07') })];
  assert.match(run('2027-01-05T10:20', { queue: q('a'), sent, events: far }).skip, /明日の朝/);
  for (const o of [{ apply: apply('2027-01-05', '2027-01-06') }, { apply: apply('2027-01-04', '2027-01-05') }, { sale: '2027-01-05T18:00+09:00' }]) {
    const m = run('2027-01-05T10:20', { queue: q('a'), sent, events: [ev('a', o)] });
    assert.match(m.text, /『a』/);
    assert.equal(m.morning, false);
  }
  assert.match(run('2027-01-06T08:00', { queue: q('a'), sent, events: far }).text, /『a』/);
});

test('締切を過ぎたお知らせは送らない', () => {
  const m = run('2027-01-08T08:10', { queue: q('a'), events: [ev('a', { apply: apply('2027-01-06', '2027-01-07') })] });
  assert.equal(m.dayDone, true);
  assert.deepEqual(m.expired, ['a']);
});

test('送れたら消す。一時的な失敗は同じ文・同じ key で送り直す。後から来たお知らせは残る', () => {
  const queue = q('a'), sent = { lastDate: '2027-01-04' };
  const m = run('2027-01-05T08:10', { queue, sent });
  const f = settle({ result: 'retry', msg: m, queue, sent });
  assert.equal(f.sent.lastDate, '2027-01-04');
  const q2 = enqueue(f.queue, [item('b')]);
  const again = run('2027-01-05T08:30', { queue: q2, sent: f.sent });
  assert.equal(again.key, m.key);
  assert.equal(again.text, m.text);
  const ok = settle({ result: 'sent', msg: again, queue: q2, sent: f.sent });
  assert.deepEqual(ok.queue.news.map((n) => n.id), ['b']);
  assert.equal(ok.queue.attempt, null);
  assert.equal(ok.sent.lastDate, '2027-01-05');
});

test('日が変わったら、前の日の文は送らずに作り直す', () => {
  const queue = q('a'), m = run('2027-01-05T21:50', { queue });
  const f = settle({ result: 'retry', msg: m, queue, sent: null });
  const n = run('2027-01-06T08:10', { queue: f.queue, sent: f.sent });
  assert.notEqual(n.key, m.key);
  assert.match(n.text, /1\/6/);
});

test('通数が足りないときは、その日はやめて翌朝に残りを送る', () => {
  const queue = q('a'), sent = { lastDate: '2027-01-30' };
  const m = run('2027-01-31T08:10', { queue, sent });
  const f = settle({ result: 'quota', msg: m, queue, sent });
  assert.match(run('2027-01-31T08:30', { queue: f.queue, sent: f.sent }).skip, /通数/);
  assert.match(run('2027-02-01T08:10', { queue: f.queue, sent: f.sent }).text, /ta/);
});

test('LINEの返事の読み分け', () => {
  assert.equal(resultOf(200), 'sent');
  assert.equal(resultOf(409, '{"message":"The retry key is already accepted"}'), 'sent');
  assert.equal(resultOf(429, '{"message":"You have reached your monthly limit."}'), 'quota');
  assert.equal(resultOf(429, '{"message":"The API rate limit has been exceeded. Try again later."}'), 'retry');
  assert.equal(resultOf(500), 'retry');
});

test('key は UUID の形で、文が同じなら同じ', () => {
  assert.match(retryKey('2027-01-05', 'あ'), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(retryKey('2027-01-05', 'あ'), retryKey('2027-01-05', 'あ'));
  assert.notEqual(retryKey('2027-01-05', 'あ'), retryKey('2027-01-06', 'あ'));
});

test('集計日の7日前だけ、朝の1通に案内を入れる（ほかに何も無い日でも送り、2回は送らない）', async () => {
  const M = await import('../scripts/line-queue.mjs');
  const q = { news: [], attempt: null }, at = (s) => Date.parse(s + ':00+09:00');
  const go = (s, sent = null) => M.decide({ now: at(s), queue: q, sent, events: [], calendarUrl: 'https://example.com/' });
  assert.deepEqual(['2027-03-24', '2027-06-23', '2027-09-23', '2027-12-24', '2027-03-23', '2027-03-25'].map(M.aggregationIn7), ['2027-03-31', '2027-06-30', '2027-09-30', '2027-12-31', null, null]);
  const m = go('2027-03-24T08:10');
  assert.match(m.text, /集計日 3\/31（水）まで、あと7日/); assert.match(m.text, /3\/30（火）までに観劇/); assert.match(m.text, /今年度の最後/);
  assert.equal(go('2027-03-24T07:50').text, undefined);
  assert.equal(go('2027-03-24T10:00', { lastDate: '2027-03-24', sent: true }).text, undefined);
  assert.equal(go('2027-03-23T08:10').text, undefined);
  assert.doesNotMatch(go('2027-06-23T08:10').text, /今年度の最後/);
});

const sale = (o) => ev('s', { channel: '一般前売', venue: '宝塚大劇場', sale: '2027-01-09T10:00+09:00', seller: 'web', page: 'https://page', ...o });
test('発売日の朝：ほかに何も無くても1通だけ送る。発売の無い日は今までと同じ', () => {
  const m = run('2027-01-09T08:10', { sales: [sale()] });
  assert.match(m.text, /🎟今日が発売日（一般前売）\n\n■月組 『s』\n　宝塚大劇場 10:00発売\n　https:\/\/page\n/);
  assert.equal(m.morning, true);
  assert.equal(run('2027-01-09T08:30', { sales: [sale()], sent: { lastDate: '2027-01-09' } }).text, undefined);
  assert.equal(run('2027-01-08T08:10', { sales: [sale()] }).dayDone, true);
  const o = { queue: q('a'), events: [ev('a', { apply: apply('2027-01-08', '2027-01-10') })] };
  assert.deepEqual(run('2027-01-08T08:10', { ...o, sales: [sale()] }), run('2027-01-08T08:10', o));
});
test('発売日の朝：買い方や時刻が未確認なら言い切らない。予定枚数終了も書く', () => {
  const t = (o) => run('2027-01-09T08:10', { sales: [sale(o)] }).text;
  for (const seller of ['umegei', null, undefined]) assert.match(t({ seller, sale: '2027-01-09' }), /時刻は公式で確認\n　買い方は公式で確認/);
  assert.match(t({ webSoldOut: '2027-01-08' }), /予定枚数終了/);
  assert.ok(!t({ troupe: null, venue: null }).includes('null'));
});
test('発売日の朝：前の日に出た発売のお知らせと二重に書かず、待ち行列から片づける', () => {
  const n = sale({ id: '/news/a' }), m = run('2027-01-09T08:10', { queue: q('/news/a', 'b'), events: [n], sales: [n] });
  assert.equal(m.text.split('『s』').length, 2);
  assert.deepEqual(m.ids.sort(), ['/news/a', 'b']);
});

test('支払いの案内：友の会は口座引落し、支払期限は共通ID＋だけ', () => {
  const e = (channel) => ({ troupe: '花組', show: '『A』', channel, apply: { end: '2027-01-05T23:00+09:00' }, url: 'u' });
  const t = (...c) => buildDigest('2027-01-05', c.map(e), [], new Map(), 'cal');
  assert.match(t('友の会 先行'), /友の会のマイページ.*口座引落し/); assert.doesNotMatch(t('友の会 先行'), /期限|ほかの先行/);
  assert.match(t('共通ID＋ 先行'), /支払期限は共通ID＋/); assert.doesNotMatch(t('共通ID＋ 先行'), /友の会|ほかの先行/);
  assert.match(t('友の会 先行', '共通ID＋ 先行'), /口座引落し[\s\S]*支払期限は共通ID＋/);
  assert.match(t('カード会員先行'), /申込先で必ず/);
});
