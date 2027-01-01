// LINEで送るお知らせの待ち行列と、「いつ・何を送るか」の判断。
// 決まり：
//   ・朝8時以降の最初の回で、「今日が締切」と前の日からの新しいお知らせを1通にまとめる（何も無い日は送らない）
//   ・タカラットの集計日（3・6・9・12月の末日）の7日前は、その案内も朝の1通に入れる
//   ・一般前売の発売日の朝は、「今日が発売日」も朝の1通に入れる
//   ・翌朝では申込開始・発売・締切に間に合わないお知らせだけ、すぐ送る（8:00〜21:59）
//   ・送れたと確かめられるまで待ち行列から消さない
//   ・一時的な失敗は、同じ文を同じ key で送り直す（LINE側で二重に届かない）
//   ・今月の通数が足りないときは、その日はやめて翌朝にもう一度試す
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { deadlinesOn, jstDate, troupeName } from './schedule-parse.mjs';

const QUEUE = new URL('../data/line-queue.json', import.meta.url);
const EMPTY = { news: [], attempt: null };

export async function loadQueue(url = QUEUE) {
  let t;
  try { t = await readFile(url, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return EMPTY; throw e; }
  return { ...EMPTY, ...JSON.parse(t) }; // 壊れていたら止める（空とみなすとお知らせが消える）
}

export async function saveQueue(q, url = QUEUE) {
  const next = JSON.stringify(q, null, 1) + '\n';
  let prev = '';
  try { prev = await readFile(url, 'utf8'); } catch {}
  if (prev !== next) await writeFile(url, next);
}

export function enqueue(q, items) {
  const have = new Set(q.news.map((n) => n.id));
  return { ...q, news: [...q.news, ...items.filter((it) => !have.has(it.id)).map(({ id, url, date, title }) => ({ id, url, date, title }))] };
}

// 同じ文なら同じ key になる（送った直後に記録が保存できなくても、送り直しで二重に届かない）
export function retryKey(day, text) {
  const h = createHash('sha256').update(day + '\n' + text).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const ms = (iso, end) => Date.parse(iso.length > 10 ? iso : `${iso}T${end ? '23:59' : '00:00'}:00+09:00`);
const nextDay = (day) => new Date(Date.parse(day + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);

// 集計日の7日前なら、その集計日 "YYYY-MM-DD"。違う日は null（集計日は公式：6・9・12・3月の末日）
export function aggregationIn7(day) {
  const d = new Date(Date.parse(day + 'T00:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
  return ['03-31', '06-30', '09-30', '12-31'].includes(d.slice(5)) ? d : null;
}

// 何を送るか。{ text, key, day, ids, morning } か、送らないなら { skip, dayDone }
// events = 公式ニュースの日程、sales = 一般前売の発売日がある予定（ニュース・友の会PDF・チケットページを合わせたもの）
export function decide({ now, queue, sent, events, sales = [], calendarUrl }) {
  const day = jstDate(new Date(now));
  const hour = new Date(now + 9 * 3600e3).getUTCHours();
  if (hour < 8 || hour >= 22) return { skip: `時間外（${hour}時）` };
  if (sent?.held === day) return { skip: '今月の通数が足りないので、今日はもう送らない' };
  // 途中で失敗した分は、同じ文・同じ key で送り直す。日が変わったら「今日が締切」が古くなるので作り直す
  if (queue.attempt?.day === day) return queue.attempt;

  const byId = new Map(events.map((e) => [e.id, e]));
  const live = queue.news.filter((n) => { const end = byId.get(n.id)?.apply?.end; return !end || ms(end, true) > now; });
  const expired = queue.news.filter((n) => !live.includes(n)).map((n) => n.id); // 締切を過ぎたものは送らずに片づける
  const morning = sent?.lastDate !== day;
  const today = morning ? sales.filter((e) => e.sale?.slice(0, 10) === day) : [];
  const make = (deadlines, news) => {
    const text = buildDigest(day, deadlines, news, byId, calendarUrl, morning ? aggregationIn7(day) : null, today);
    return { text, key: retryKey(day, text), day, ids: [...new Set([...[...deadlines, ...today, ...news].map((x) => x.id), ...expired])], morning };
  };
  if (morning) {
    const dl = deadlinesOn(day, events).filter((e) => ms(e.apply.end, true) > now);
    const dlIds = new Set([...dl, ...today].map((e) => e.id));
    const news = live.filter((n) => !dlIds.has(n.id));
    if (!dl.length && !today.length && !news.length && !aggregationIn7(day)) return { skip: '今日が締切のものも、新しいお知らせもない', dayDone: true, expired };
    return make(dl, news);
  }
  // 朝の便のあとに出たもの：翌朝9時より前に動きがあるものだけ、すぐ送る
  const limit = Date.parse(`${nextDay(day)}T09:00:00+09:00`);
  const urgent = live.filter((n) => {
    const e = byId.get(n.id);
    return [e?.apply?.start && ms(e.apply.start), e?.sale && ms(e.sale), e?.apply?.end && ms(e.apply.end, true)].some((t) => t && t < limit);
  });
  return urgent.length ? make([], urgent) : { skip: queue.news.length ? `明日の朝にまとめる（${queue.news.length}件）` : '新しいお知らせはない' };
}

// 送った結果から、次の待ち行列と送信記録を作る
export function settle({ result, msg, queue, sent }) {
  if (result === 'sent') {
    const ids = new Set(msg.ids);
    return { queue: { news: queue.news.filter((n) => !ids.has(n.id)), attempt: null }, sent: { lastDate: msg.morning ? msg.day : sent?.lastDate ?? null, sent: true } };
  }
  if (result === 'quota') return { queue: { ...queue, attempt: null }, sent: { lastDate: sent?.lastDate ?? null, sent: false, held: msg.day } };
  return { queue: { ...queue, attempt: msg }, sent };
}

const W = '日月火水木金土';
const md = (iso) => { const x = new Date(iso.slice(0, 10) + 'T00:00:00Z'); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}（${W[x.getUTCDay()]}）${iso.length > 10 ? iso.slice(11, 16) : ''}`; };
const name = (e) => `${troupeName(e)} ${e.show ?? e.title}`.trim();
const MAX_NEWS = 8;

export function buildDigest(day, deadlines, news, byId, calendarUrl, agg = null, sales = []) {
  const L = [`【すみれ手帖】${md(day)}`, ''];
  if (deadlines.length) {
    L.push('⏰今日が申込締切', '');
    for (const e of deadlines) L.push(`■${name(e)}`, `　${e.channel} ${e.apply.end.length > 10 ? e.apply.end.slice(11, 16) + 'まで' : ''}`.trimEnd(), `　${e.url}`, '');
    // 当落・入金は公開ページから取れないので、どこで確かめるかを必ず書く（入金漏れを防ぐ）
    const clubs = ['友の会', '共通ID＋'].filter((c) => deadlines.some((e) => e.channel.startsWith(c)));
    // 友の会の先行は口座引落し。支払期限があるのは共通ID＋（公式の支払い案内、2027-01-01確認）
    if (clubs.includes('友の会')) L.push('当落は友の会のマイページで必ずご確認ください（支払いは口座引落しです）');
    if (clubs.includes('共通ID＋')) L.push('当落日・支払期限は共通ID＋のマイページで必ずご確認ください');
    if (!clubs.length || deadlines.some((e) => !['友の会', '共通ID＋'].some((c) => e.channel.startsWith(c)))) L.push('ほかの先行の当落日・支払期限は、申込先で必ずご確認ください');
    L.push('');
  }
  if (sales.length) {
    L.push('🎟今日が発売日（一般前売）', '');
    for (const e of sales) {
      L.push(`■${name(e)}${e.planned && e.seller === undefined ? '（予定）' : ''}`, `　${e.venue ? e.venue + ' ' : ''}${e.sale.length > 10 ? e.sale.slice(11, 16) + '発売' : '時刻は公式で確認'}`);
      // 買い方が公式Webと確かめられていないときは、どこで買えるかを言わない
      if (e.webSoldOut) L.push('　公式Webの取扱いは「予定枚数終了」のお知らせが出ています');
      else if (e.seller !== 'web') L.push('　買い方は公式で確認');
      if (e.conflict) L.push('　公式の案内で発売日が分かれています。公式で確認');
      L.push(`　${e.id.startsWith('/news/') ? e.url : e.page ?? e.url}`, '');
    }
  }
  if (news.length) {
    L.push('🎫新しいチケットのお知らせ', '');
    for (const n of news.slice(0, MAX_NEWS)) {
      const e = byId.get(n.id);
      L.push(`■${e ? name(e) : n.title}`);
      if (e?.apply?.start) L.push(`　${e.channel} 申込 ${md(e.apply.start)}〜${e.apply.end ? md(e.apply.end) : ''}`);
      else if (e?.sale) L.push(`　${e.channel} ${md(e.sale)}発売`);
      L.push(`　${n.url}`, '');
    }
    if (news.length > MAX_NEWS) L.push(`ほか${news.length - MAX_NEWS}件は公式サイトのお知らせで`, '');
  }
  if (agg) {
    const before = md(new Date(Date.parse(agg + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10));
    L.push(`💎タカラットの集計日 ${md(agg)}まで、あと7日`, '');
    L.push(`・チケット：${before}までに観劇する分が目安`, `・キャトルレーヴの店舗：${before}までに買う分が目安（会員証の提示を忘れずに）`, '・オンライン：発送の1か月後以降に加算なので、今からの注文は間に合わない見込み');
    if (agg.slice(5) === '03-31') L.push('・今年度の最後の集計です');
    L.push('　あと何pt？ https://dengennavi.github.io/sumire-techo/#calc', '');
  }
  L.push('ほかの予定はカレンダーで', calendarUrl, '', '申込前に必ず公式ページで日時を確かめてください（すみれ手帖は非公式です）');
  return L.join('\n').slice(0, 4900);
}
