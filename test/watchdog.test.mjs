import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge } from '../scripts/watchdog.mjs';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const run = (o) => ({ status: 'completed', conclusion: 'success', createdAt: '2026-12-03T06:00:00Z', updatedAt: '2026-12-03T11:30:00Z', databaseId: 1, ...o });

test('動いている回があれば何もしない', () => {
  const r = judge([run({ status: 'in_progress', conclusion: '' }), run({ updatedAt: '2026-12-03T01:00:00Z' })], NOW);
  assert.equal(r.restart, false);
  assert.deepEqual(r.problems, []);
});

test('動いておらず、最後の回が45分以内に終わっていれば何もしない（次の回の起動待ち）', () => {
  const r = judge([run({ updatedAt: '2026-12-03T11:20:00Z' })], NOW);
  assert.equal(r.restart, false);
});

test('動いておらず、最後の回が45分より前に終わっていたら起動し直して知らせる', () => {
  const r = judge([run({ updatedAt: '2026-12-03T10:00:00Z' })], NOW);
  assert.equal(r.restart, true);
  assert.match(r.problems[0], /止まっていました.*12-03 19:00.*120分前/);
});

test('記録が1件もなければ起動し直す', () => {
  assert.equal(judge([], NOW).restart, true);
});

test('直近3回のうち失敗した回を知らせる（取り消しは知らせない）', () => {
  const r = judge([
    run({ status: 'in_progress', conclusion: '', databaseId: 5 }),
    run({ conclusion: 'failure', databaseId: 4, updatedAt: '2026-12-03T11:00:00Z' }),
    run({ conclusion: 'cancelled', databaseId: 3, updatedAt: '2026-12-03T10:00:00Z' }),
    run({ conclusion: 'success', databaseId: 2, updatedAt: '2026-12-03T09:00:00Z' }),
    run({ conclusion: 'failure', databaseId: 1, updatedAt: '2026-12-03T08:00:00Z' }),
  ], NOW);
  assert.equal(r.restart, false);
  assert.deepEqual(r.failedRunIds, [4]);
  assert.match(r.problems[0], /番号 4.*failure/);
});
