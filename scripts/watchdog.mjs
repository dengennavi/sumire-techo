// 抽選お知らせの見回り（news-watch.yml）が止まっていないか・失敗していないかを判断する。
// 見張り役（watchdog.yml）から1時間ごとに呼ぶ。GitHub の定時実行は間引かれるので、見張り役自身も遅れることがある。
// 使い方: gh run list -w news-watch.yml -L 10 --json status,conclusion,createdAt,updatedAt,databaseId | node scripts/watchdog.mjs
// 出力（JSON）: { restart: 起動し直すか, problems: [知らせる文], failedRunIds: [失敗した回の番号] }

export const STALE_MIN = 45; // 見回りが動いておらず、最後の回が終わってからこの分数を超えたら「止まっている」

const ACTIVE = new Set(['in_progress', 'queued', 'waiting', 'pending', 'requested']);
const jst = (iso) => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().replace('T', ' ').slice(5, 16);

export function judge(runs, nowMs) {
  const problems = [];
  const failedRunIds = [];
  const active = runs.some((r) => ACTIVE.has(r.status));
  const done = runs.filter((r) => r.status === 'completed').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const last = done[0];
  let restart = false;
  if (!active) {
    const ageMin = last ? (nowMs - Date.parse(last.updatedAt)) / 60e3 : Infinity;
    if (ageMin > STALE_MIN) {
      restart = true;
      problems.push(last
        ? `見回りが止まっていました（最後の回が終わったのは ${jst(last.updatedAt)}、${Math.round(ageMin)}分前）。起動し直しました。`
        : '見回りの記録が1件もありません。起動し直しました。');
    }
  }
  // 直近の終わった回のうち、失敗したもの（成功・取り消し以外）。古いものまで遡ると何度も知らせるので3回分だけ見る
  for (const r of done.slice(0, 3)) {
    if (r.conclusion && r.conclusion !== 'success' && r.conclusion !== 'cancelled') {
      failedRunIds.push(r.databaseId);
      problems.push(`見回りの回（番号 ${r.databaseId}、${jst(r.createdAt)} 開始）が「${r.conclusion}」で終わりました。LINEに送れなかった可能性があります。`);
    }
  }
  return { restart, problems, failedRunIds };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let input = '';
  for await (const c of process.stdin) input += c;
  console.log(JSON.stringify(judge(JSON.parse(input || '[]'), Date.now())));
}
