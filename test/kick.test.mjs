// gas/watchdog-kick.gs の計算部分を node で試す（Google 上の部分は呼ばない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
vm.runInNewContext(readFileSync(new URL('../gas/watchdog-kick.gs', import.meta.url), 'utf8'), ctx);
const now = Date.parse('2026-12-04T00:00:00Z');
const ago = (min) => new Date(now - min * 60e3).toISOString();

test('動いている回があれば止まっていない', () => {
  assert.equal(ctx.staleReason_([{ status: 'in_progress', updated_at: ago(300) }], now), null);
});

test('終わってから90分以内なら止まっていない', () => {
  assert.equal(ctx.staleReason_([{ status: 'completed', updated_at: ago(80) }], now), null);
});

test('終わってから90分を超えたら止まっている（いちばん新しい回で判断）', () => {
  const r = ctx.staleReason_([{ status: 'completed', updated_at: ago(200) }, { status: 'completed', updated_at: ago(120) }], now);
  assert.match(r, /120 分動いていません/);
  assert.match(r, /12-04 07:00/);
});

test('記録がなければ止まっている', () => {
  assert.match(ctx.staleReason_([], now), /1件もありません/);
});

test('メールは6時間に1回まで', () => {
  assert.equal(ctx.canMail_(0, now), true);
  assert.equal(ctx.canMail_(now - 5 * 3600e3, now), false);
  assert.equal(ctx.canMail_(now - 6 * 3600e3, now), true);
});
