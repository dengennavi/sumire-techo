/**
 * すみれ手帖 見張り役の起動係（Google Apps Script / 無料）
 * GitHub の定時実行は間引かれて、何時間も動かないことがある（2026-12-02〜03 に32時間止まった）。
 * そこで GAS の時間トリガー（1時間ごと）から、GitHub の見張り役（watchdog.yml）を起動する。
 * あわせて、抽選お知らせの見回り（news-watch.yml）が長く止まっていたら、GAS からも直接起動し直し、
 * Gmail で知らせる（GitHub 側がまるごと動かないときの、別の道）。
 *
 * 置き方（1回だけ）：
 *   1. GitHub で fine-grained personal access token を作る
 *      対象リポジトリ：dengennavi/sumire-techo だけ／権限：Repository permissions の「Actions」を Read and write
 *   2. https://script.google.com で新しいプロジェクトを作り、このファイルの中身を全部貼る
 *   3. プロジェクトの設定 → スクリプト プロパティ に GH_TOKEN（1のトークン）を登録
 *   4. エディタで関数 setup を選んで実行（初回は許可の画面が出る）
 */

var REPO = 'dengennavi/sumire-techo';
var STALE_MIN = 90;          // 見回りがこの分数を超えて動いていなければ、GAS からも起動し直して知らせる
var MAIL_GAP_MS = 6 * 3600e3; // 同じ知らせのメールは6時間に1回まで

var ACTIVE = { in_progress: 1, queued: 1, waiting: 1, pending: 1, requested: 1 };

// ---------- 純粋な計算（テストで試す部分） ----------

// runs: GitHub API の workflow_runs（新しい順）。見回りが止まっているなら、その説明の文を返す。動いていれば null
function staleReason_(runs, nowMs) {
  runs = runs || [];
  for (var i = 0; i < runs.length; i++) if (ACTIVE[runs[i].status]) return null;
  var last = 0;
  runs.forEach(function (r) { var t = Date.parse(r.updated_at); if (t > last) last = t; });
  if (!last) return '見回りの記録が1件もありません。';
  var min = Math.round((nowMs - last) / 60e3);
  if (min <= STALE_MIN) return null;
  return '見回りが ' + min + ' 分動いていません（最後の回が終わったのは ' + jst_(last) + '）。';
}

// 同じ種類のメールを送ってよいか
function canMail_(lastMs, nowMs) {
  return !lastMs || nowMs - lastMs >= MAIL_GAP_MS;
}

function jst_(ms) {
  return new Date(ms + 9 * 3600e3).toISOString().replace('T', ' ').slice(5, 16);
}

// ---------- Google 上で動く部分 ----------

function gh_(method, path, body) {
  var token = PropertiesService.getScriptProperties().getProperty('GH_TOKEN');
  if (!token) throw new Error('スクリプト プロパティに GH_TOKEN がありません');
  var opt = {
    method: method,
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true,
  };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + path, opt);
  return { code: res.getResponseCode(), text: res.getContentText() };
}

function dispatch_(workflow) {
  var r = gh_('post', '/actions/workflows/' + workflow + '/dispatches', { ref: 'main' });
  if (r.code < 200 || r.code >= 300) throw new Error(workflow + ' を起動できませんでした（' + r.code + '）' + r.text.slice(0, 200));
}

function mail_(kind, text) {
  var props = PropertiesService.getScriptProperties();
  var key = 'MAILED_' + kind;
  var now = Date.now();
  if (!canMail_(Number(props.getProperty(key) || 0), now)) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '【すみれ手帖】見回りの知らせ（GASから）',
    text + '\n\n見回りの記録: https://github.com/' + REPO + '/actions/workflows/news-watch.yml\n（GAS の起動係が自動で送っています）');
  props.setProperty(key, String(now));
}

// 1時間ごとに呼ばれる
function kick() {
  var notes = [];
  try {
    dispatch_('watchdog.yml');
  } catch (e) {
    notes.push('見張り役の起動に失敗：' + e.message + '\nトークンの期限切れや権限の不足が考えられます。');
    mail_('KICK', notes.join('\n'));
  }
  try {
    var r = gh_('get', '/actions/workflows/news-watch.yml/runs?per_page=10');
    if (r.code !== 200) throw new Error('見回りの記録を読めませんでした（' + r.code + '）');
    var reason = staleReason_(JSON.parse(r.text).workflow_runs, Date.now());
    if (reason) {
      dispatch_('news-watch.yml');
      notes.push(reason + 'GAS から起動し直しました。');
      mail_('STALE', reason + 'GAS から起動し直しました。');
    }
  } catch (e) {
    notes.push('見回りの確認に失敗：' + e.message);
    mail_('CHECK', '見回りの確認に失敗：' + e.message);
  }
  console.log(notes.length ? notes.join('\n') : '異常なし（見張り役を起動した）');
}

// 最初に1回だけ手で実行する：1時間ごとのトリガーを作り直して、その場で1回動かす
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'kick') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('kick').timeBased().everyHours(1).create();
  kick();
}
