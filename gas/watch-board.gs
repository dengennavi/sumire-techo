/**
 * すみれ手帖 見張り当番の掲示板（Google Apps Script / 無料）
 * みんなで公式リセールを見張る：時間帯ごとの当番の登録と、「出てた！」の報告を共有する。
 *
 * 置き方（1回だけ）：
 *   1. https://script.google.com で新しいプロジェクトを作り、このファイルの中身を全部貼る
 *   2. デプロイ → 新しいデプロイ → 種類「ウェブアプリ」／次のユーザーとして実行「自分」／アクセスできるユーザー「全員」
 *   3. 出てきたウェブアプリのURL（…/exec）を config.js の boardUrl に入れる
 *
 * 読み：GET ?action=view&callback=fn&show=<公演キー>  → JSONP（公式に書いてある「ブラウザから呼ぶ方法」）
 * 書き：POST 本文が JSON 文字列（text/plain）。返事は読まない（ブラウザ側は no-cors で送る）
 *   {action:"shift", show, day:"YYYY-MM-DD", slot:0-5, name}   当番に入る（同じ名前でもう一度送ると外れる）
 *   {action:"found", show, name}                                「出てた！」を報告
 * 保存先：スクリプトのプロパティ（上限 1つ9KB・全体500KB）。古いものは書くたびに消す。
 * 荒らし対策：公演は公開中の data/schedule.json にあるものだけ受け付ける／名前は20文字まで／
 *   全体で10分に60件まで／同じ公演の「出てた！」は同じ名前なら2分に1回まで／1枠5人まで。
 */

var SITE = 'https://dengennavi.github.io/sumire-techo/';
var SLOTS = 6;            // 7〜10・10〜13・13〜16・16〜19・19〜22・22〜24時
var PER_SLOT = 5;         // 1つの時間帯に入れる人数（保存の上限9KBに収まる数）
var FOUND_KEEP_MS = 6 * 3600e3;  // 「出てた！」は6時間だけ見せる
var FOUND_MAX = 30;

// ---------- 純粋な計算（テストで試す部分） ----------

function cleanName_(s) {
  s = String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim();
  return s.slice(0, 20);
}

function jstDay_(ms) {
  return new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
}

// 公演1つ分の当番：{ "YYYY-MM-DD": [ [名前...], ...6つ ] }。今日より前の日は消す
function applyShift_(shifts, day, slot, name, nowMs) {
  var today = jstDay_(nowMs);
  var out = {};
  Object.keys(shifts || {}).forEach(function (d) { if (d >= today) out[d] = shifts[d]; });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today) return { shifts: out, ok: false, why: 'day' };
  // 2日先まで（今日・明日・あさって）
  var limit = jstDay_(nowMs + 2 * 864e5);
  if (day > limit) return { shifts: out, ok: false, why: 'day' };
  slot = Number(slot);
  if (!(slot >= 0 && slot < SLOTS && Math.floor(slot) === slot)) return { shifts: out, ok: false, why: 'slot' };
  name = cleanName_(name);
  if (!name) return { shifts: out, ok: false, why: 'name' };
  var rows = out[day] ? out[day].map(function (r) { return r.slice(); }) : [];
  while (rows.length < SLOTS) rows.push([]);
  var i = rows[slot].indexOf(name);
  if (i >= 0) rows[slot].splice(i, 1);                       // もう一度押したら外れる
  else if (rows[slot].length >= PER_SLOT) return { shifts: out, ok: false, why: 'full' };
  else rows[slot].push(name);
  out[day] = rows;
  return { shifts: out, ok: true };
}

// 「出てた！」：[{k:公演キー, t:時刻ms, n:名前}]。6時間より古いものと60件より多い分は消す
function applyFound_(list, show, name, nowMs) {
  var keep = (list || []).filter(function (x) { return nowMs - x.t < FOUND_KEEP_MS; });
  name = cleanName_(name) || '名無し';
  var dup = keep.some(function (x) { return x.k === show && x.n === name && nowMs - x.t < 2 * 60e3; });
  if (dup) return { list: keep, ok: false, why: 'dup' };
  keep.unshift({ k: show, t: nowMs, n: name });
  return { list: keep.slice(0, FOUND_MAX), ok: true };
}

function view_(shifts, found, show, nowMs) {
  var today = jstDay_(nowMs);
  var s = {};
  Object.keys(shifts || {}).forEach(function (d) { if (d >= today) s[d] = shifts[d]; });
  return {
    now: nowMs,
    shifts: s,
    found: (found || []).filter(function (x) { return nowMs - x.t < FOUND_KEEP_MS; }),
    show: show || null,
  };
}

// ---------- Google 上で動く部分 ----------

function props_() { return PropertiesService.getScriptProperties(); }
function shiftKey_(show) { return 's:' + Utilities.base64EncodeWebSafe(Utilities.newBlob(show).getBytes()).slice(0, 200); }
function readJson_(key, dflt) { var v = props_().getProperty(key); return v ? JSON.parse(v) : dflt; }
// 保存の上限（1つ9KB）を超えるなら書かない
function writeJson_(key, obj) {
  var json = JSON.stringify(obj);
  if (Utilities.newBlob(json).getBytes().length > 8800) return false;
  props_().setProperty(key, json);
  return true;
}

// 公開中の公演の一覧（1時間キャッシュ）。ここに無い公演は受け付けない
function knownShows_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('shows');
  if (hit) return JSON.parse(hit);
  var res = UrlFetchApp.fetch(SITE + 'data/schedule.json', { muteHttpExceptions: true });
  var keys = [];
  if (res.getResponseCode() === 200) {
    JSON.parse(res.getContentText()).events.forEach(function (e) {
      if (e.troupe && e.show) keys.push(e.troupe + '|' + (e.venue || '') + '|' + e.show);
    });
  }
  cache.put('shows', JSON.stringify(keys), 3600);
  return keys;
}

// 全体で10分に60件まで
function rateOk_() {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get('writes') || 0);
  if (n >= 60) return false;
  cache.put('writes', String(n + 1), 600);
  return true;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var show = p.show || '';
  var body = view_(show ? readJson_(shiftKey_(show), {}) : {}, readJson_('found', []), show, Date.now());
  var cb = p.callback;
  if (cb && /^[A-Za-z_$][\w$]{0,40}$/.test(cb)) {
    return ContentService.createTextOutput(cb + '(' + JSON.stringify(body) + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, why: 'json' }); }
  var show = String(req.show || '');
  if (knownShows_().indexOf(show) < 0) return out({ ok: false, why: 'show' });
  if (!rateOk_()) return out({ ok: false, why: 'busy' });
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var now = Date.now();
    if (req.action === 'shift') {
      var key = shiftKey_(show);
      var r = applyShift_(readJson_(key, {}), String(req.day || ''), req.slot, req.name, now);
      if (r.ok && !writeJson_(key, r.shifts)) return out({ ok: false, why: 'full' });
      return out({ ok: r.ok, why: r.why });
    }
    if (req.action === 'found') {
      var f = applyFound_(readJson_('found', []), show, req.name, now);
      if (f.ok && !writeJson_('found', f.list)) return out({ ok: false, why: 'full' });
      return out({ ok: f.ok, why: f.why });
    }
    return out({ ok: false, why: 'action' });
  } finally {
    lock.releaseLock();
  }
}

// node のテストから読むため（Google 上では module は無いので何もしない）
if (typeof module !== 'undefined') module.exports = { applyShift_: applyShift_, applyFound_: applyFound_, view_: view_, cleanName_: cleanName_, jstDay_: jstDay_ };
