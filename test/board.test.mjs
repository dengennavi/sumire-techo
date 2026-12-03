// gas/watch-board.gs の計算部分を node で試す（Google 上の部分は呼ばない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL('../gas/watch-board.gs', import.meta.url), 'utf8'), ctx);
const B = ctx.module.exports;
const NOW = Date.parse('2026-12-03T06:00:00Z'); // 日本時間 12/3 15:00
const SHOW = '月組|宝塚大劇場|『天穹のアルテミス』『Belle Époque』';
const plain = (o) => JSON.parse(JSON.stringify(o));

test('当番に入る・もう一度押すと外れる', () => {
  let r = B.applyShift_({}, '2026-12-03', 2, 'さき', NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(plain(r.shifts['2026-12-03'][2]), ['さき']);
  r = B.applyShift_(r.shifts, '2026-12-03', 2, 'さき', NOW);
  assert.deepEqual(plain(r.shifts['2026-12-03'][2]), []);
});

test('1枠5人まで', () => {
  let s = {};
  for (const n of ['a', 'b', 'c', 'd', 'e']) s = B.applyShift_(s, '2026-12-04', 0, n, NOW).shifts;
  const r = B.applyShift_(s, '2026-12-04', 0, 'f', NOW);
  assert.equal(r.ok, false);
  assert.equal(r.why, 'full');
});

test('過去の日・3日以上先・変な時間帯・空の名前は受け付けない', () => {
  assert.equal(B.applyShift_({}, '2026-12-02', 0, 'a', NOW).why, 'day');
  assert.equal(B.applyShift_({}, '2026-12-06', 0, 'a', NOW).why, 'day');
  assert.equal(B.applyShift_({}, '2026-12-05', 0, 'a', NOW).ok, true);
  assert.equal(B.applyShift_({}, '2026-12-03', 6, 'a', NOW).why, 'slot');
  assert.equal(B.applyShift_({}, '2026-12-03', 1.5, 'a', NOW).why, 'slot');
  assert.equal(B.applyShift_({}, '2026-12-03', 0, '  ', NOW).why, 'name');
});

test('昨日までの当番は書くときに消える', () => {
  const r = B.applyShift_({ '2026-12-02': [['x']] }, '2026-12-03', 0, 'a', NOW);
  assert.deepEqual(Object.keys(r.shifts), ['2026-12-03']);
});

test('名前：タグや制御文字を消して20文字まで', () => {
  assert.equal(B.cleanName_('<b>さき</b>\n'), 'bさき/b');
  assert.equal(B.cleanName_('あ'.repeat(30)).length, 20);
});

test('出てた！：新しい順・同じ人の同じ公演は2分空ける・6時間で消える', () => {
  let r = B.applyFound_([], SHOW, 'さき', NOW);
  assert.equal(r.ok, true);
  assert.equal(B.applyFound_(r.list, SHOW, 'さき', NOW + 60e3).why, 'dup');
  r = B.applyFound_(r.list, SHOW, 'さき', NOW + 3 * 60e3);
  assert.equal(r.list.length, 2);
  assert.equal(r.list[0].t, NOW + 3 * 60e3);
  const v = B.view_({}, r.list, SHOW, NOW + 6 * 3600e3 + 60e3);
  assert.equal(v.found.length, 1);
});

test('名前なしの出てた！は「名無し」', () => {
  assert.equal(B.applyFound_([], SHOW, '', NOW).list[0].n, '名無し');
});

test('最悪でも保存の上限9KBに収まる（3日×6枠×5人×20文字）', () => {
  let s = {};
  const days = ['2026-12-03', '2026-12-04', '2026-12-05'];
  for (const d of days) for (let slot = 0; slot < 6; slot++) for (let i = 0; i < 5; i++) s = B.applyShift_(s, d, slot, String(i) + 'あ'.repeat(19), NOW).shifts;
  assert.ok(Buffer.byteLength(JSON.stringify(s)) < 8800, Buffer.byteLength(JSON.stringify(s)) + 'バイト');
  let f = [];
  for (let i = 0; i < 40; i++) f = B.applyFound_(f, SHOW, String(i) + 'あ'.repeat(19), NOW + i * 1000).list;
  assert.equal(f.length, 30);
  assert.ok(Buffer.byteLength(JSON.stringify(f)) < 8800, Buffer.byteLength(JSON.stringify(f)) + 'バイト');
});
