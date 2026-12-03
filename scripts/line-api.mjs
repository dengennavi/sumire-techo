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
export async function broadcast(text) {
  const quota = await line('/v2/bot/message/quota');
  const used = await line('/v2/bot/message/quota/consumption');
  console.log(`今月の通数: ${used.totalUsage} / ${quota.value ?? '無制限'}`);
  await line('/v2/bot/message/broadcast', { method: 'POST', body: JSON.stringify({ messages: [{ type: 'text', text }] }) });
  console.log('LINEに送信した');
}
