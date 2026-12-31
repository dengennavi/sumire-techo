// LINE Messaging API の小さな部品（watch-news.mjs と daily-deadline.mjs で共有）
// 鍵：LINE_CHANNEL_ID と LINE_CHANNEL_SECRET から15分だけ使える鍵をその都度作る（長期トークンがあればそれを使う）
let token = process.env.LINE_CHANNEL_ACCESS_TOKEN;

export async function getToken() {
  if (token) return token;
  const { LINE_CHANNEL_ID: id, LINE_CHANNEL_SECRET: secret } = process.env;
  if (!id || !secret) return null;
  const res = await fetch('https://api.line.me/oauth2/v3/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
  });
  if (!res.ok) throw new Error(`LINE token ${res.status}: ${await res.text()}`);
  return (token = (await res.json()).access_token);
}

export async function line(path, init = {}) {
  const res = await fetch('https://api.line.me' + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`LINE ${path} ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

// 友だち全員に1通送る。今月の通数も表示する
// key（X-Line-Retry-Key）を付けるので、同じ文を同じ key で送り直しても、LINE側で1回しか届かない（24時間以内）
// 戻り値: 'sent' 送れた ／ 'quota' 今月の通数が足りず送られていない ／ 'retry' 届いたかわからない・一時的な失敗（同じ key で送り直す）
export async function broadcast(text, key) {
  try {
    const quota = await line('/v2/bot/message/quota');
    const used = await line('/v2/bot/message/quota/consumption');
    console.log(`今月の通数: ${used.totalUsage} / ${quota.value ?? '無制限'}`);
  } catch (e) { console.error('通数を確かめられなかった（送信は続ける）: ' + e.message); }
  let res, body = '';
  try {
    res = await fetch('https://api.line.me/v2/bot/message/broadcast', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-Line-Retry-Key': key },
      body: JSON.stringify({ messages: [{ type: 'text', text }] }),
      signal: AbortSignal.timeout(30000),
    });
    body = await res.text();
  } catch (e) {
    if (!res?.ok) { console.error('送信の返事が受け取れなかった: ' + e.message); return 'retry'; }
  }
  const r = resultOf(res.status, body);
  console[r === 'sent' ? 'log' : 'error'](r === 'sent' ? 'LINEに送信した' : `送信できなかった ${res.status}: ${body}`);
  return r;
}

export function resultOf(status, body = '') {
  if ((status >= 200 && status < 300) || status === 409) return 'sent'; // 409 = 同じ key がすでに受け付けられている
  if (status === 429 && /monthly limit/i.test(body)) return 'quota';
  return 'retry';
}
