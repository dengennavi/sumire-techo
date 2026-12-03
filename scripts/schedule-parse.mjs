// 公式のチケットのお知らせページ1件から日程を取り出す（DOM非依存）。
// 取れるのは公開ページに書いてある分だけ：
//   友の会 抽選 … 申込の開始・締切（当落・入金はマイページにしか無いので取らない）
//   共通ID＋ 先行 … 申込の開始・締切、照会期間の開始（＝当落発表）
//   一般前売     … 販売開始
// 推測の日付は入れない。取れなかった項目は missing に残す。

const decode = (s) => s
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

// ページ本文を行の配列にする（「Tweet」の次から「サイトマップ」の前まで）
export function pageLines(html) {
  const t = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
    .replace(/<br\s*\/?>|<\/(p|tr|li|h\d|dt|dd|td|th|div)>/g, '\n')
    .replace(/<[^>]+>/g, '');
  const L = decode(t).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const s = L.indexOf('Tweet');
  const e = L.indexOf('サイトマップ');
  return L.slice(s + 1, e < 0 ? undefined : e);
}

const z2 = (n) => String(n).padStart(2, '0');

// 「2026年12月5日（土）10:00」「12月15日（火）10:00」「11月21日（土）10時」→ "2026-12-05T10:00+09:00"
// 年が無いときはお知らせの年月から決める（12月のお知らせに「1月」とあれば翌年）
export function toIso(str, baseY, baseM) {
  const m = str.match(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日[^0-9]*(?:(\d{1,2})(?::(\d{2})|時))?/);
  if (!m) return null;
  let y = m[1] ? +m[1] : baseY;
  if (!m[1] && +m[2] < baseM - 6) y++;
  const d = `${y}-${z2(m[2])}-${z2(m[3])}`;
  return m[4] ? `${d}T${z2(m[4])}:${m[5] ?? '00'}+09:00` : d;
}

function range(str, y, mo) {
  const [a, b] = str.split(/[～〜~]/);
  return { start: a ? toIso(a, y, mo) : null, end: b && /\d/.test(b) ? toIso(b, y, mo) : null };
}

// 日程を取る対象か（タイトルだけで判定。ページを取りに行く前に使う）
export function channelOf(title) {
  if (/^（追）/.test(title)) return null; // 売り切れ・変更などの追記
  if (/^＜宝塚友の会 チケット先行販売/.test(title)) return '友の会 ' + ((title.match(/第\d抽選/) || [])[0] ?? '先行');
  if (/^＜宝塚歌劇共通ID＋ チケット先行販売/.test(title)) return '共通ID＋ 先行';
  if (/^＜一般前売＞/.test(title)) return '一般前売';
  return null;
}

// item = news-parse.mjs の parseNews が返す1件、html = そのお知らせページ
export function parseSchedule(item, html) {
  const channel = channelOf(item.title);
  if (!channel) return null;
  const [y, mo] = item.date.split('.').map(Number);
  const L = pageLines(html);
  const t = item.title;
  const ev = {
    id: item.id,
    url: item.url,
    newsDate: item.date.replace(/\./g, '-'),
    title: t,
    troupe: (t.match(/[花月雪星宙]組|専科/) || [])[0] ?? null,
    venue: (t.match(/＞\s*(?:[花月雪星宙]組|専科)?\s*(.+?)公演/) || [])[1]?.trim() ?? null,
    show: (t.match(/『[\s\S]*』/) || [])[0] ?? null,
    channel,
    apply: null,  // { start, end } 申込期間
    result: null, // 当落発表（照会開始）
    sale: null,   // 一般前売の販売開始
    run: null,    // { start, end } 公演期間（日付だけ）。公式リセールは公演日の前日まで
    missing: [],
  };
  // 見出しの行の後ろ、無ければ次の行から日付を読む
  const after = (re) => {
    const i = L.findIndex((l) => re.test(l));
    if (i < 0) return null;
    const rest = L[i].replace(re, '').replace(/^[：:\s]+/, '');
    return /\d/.test(rest) ? rest : (L[i + 1] ?? null);
  };
  // 公演期間：「公演期間：2027年2月13日（土）～3月28日（日）」または本文中の「（2026年12月12日〜2027年1月24日）」
  const runLine = after(/^公演期間/) ?? (L.find((x) => /（\d{4}年\d{1,2}月\d{1,2}日[〜～~]/.test(x)) || '').replace(/^[\s\S]*?（(\d{4}年[^）]*)）[\s\S]*$/, '$1');
  if (runLine && /\d/.test(runLine)) {
    const [a, b] = runLine.split(/[～〜~]/);
    const st = a && toIso(a, y, mo);
    if (st) {
      const sy = +st.slice(0, 4), sm = +st.slice(5, 7);
      const en = b ? toIso(b, sy, sm) : null;
      // 終わりが始まりより前になったら翌年（年の無い「12月19日〜2月7日」など。toIso で補えなかった分だけ）
      const fixEnd = en && en.slice(0, 10) < st.slice(0, 10) ? (+en.slice(0, 4) + 1) + en.slice(4) : en;
      ev.run = { start: st.slice(0, 10), end: fixEnd ? fixEnd.slice(0, 10) : null };
    }
  }
  if (!ev.run) ev.missing.push('run');
  if (channel === '一般前売') {
    const l = L.find((x) => /より販売を開始/.test(x));
    if (l) ev.sale = toIso(l.replace(/^[\s\S]*の前売券は、/, ''), y, mo);
    if (!ev.sale) ev.missing.push('sale');
  } else {
    const ap = after(/^申込期間/);
    if (ap) ev.apply = range(ap, y, mo);
    if (!ev.apply?.start) ev.missing.push('applyStart');
    if (!ev.apply?.end) ev.missing.push('applyEnd');
    if (channel.startsWith('共通ID＋')) {
      const rs = after(/^照会期間/);
      if (rs) ev.result = range(rs, y, mo).start;
      if (!ev.result) ev.missing.push('result');
    }
  }
  return ev;
}

// schedule.json に1件入れる（同じ id は上書き）
export function upsert(schedule, ev) {
  const events = schedule.events.filter((e) => e.id !== ev.id);
  events.push(ev);
  events.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { ...schedule, events };
}

// 日本時間の日付 "YYYY-MM-DD"
export function jstDate(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
}

const W = '日月火水木金土';
const md = (day) => { const x = new Date(day + 'T00:00:00Z'); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}（${W[x.getUTCDay()]}）`; };

// 今日が申込締切のものだけ。無ければ null（送らない）
export function deadlinesOn(day, events) {
  return events.filter((e) => e.apply?.end?.slice(0, 10) === day);
}

export function buildDeadlineMessage(day, events, calendarUrl) {
  const hit = deadlinesOn(day, events);
  if (!hit.length) return null;
  const lines = [`【すみれ手帖】${md(day)} 今日が申込締切`, ''];
  for (const e of hit) {
    const time = e.apply.end.length > 10 ? e.apply.end.slice(11, 16) + 'まで' : '';
    lines.push(`⏰${e.troupe ?? ''} ${e.show ?? e.title}`.trim(), `　${e.channel} ${time}`.trimEnd(), `　${e.url}`, '');
  }
  // 当落・入金は公開ページから取れないので、どこで確かめるかを必ず書く（入金漏れを防ぐ）
  const clubs = ['友の会', '共通ID＋'].filter((c) => hit.some((e) => e.channel.startsWith(c)));
  lines.push(`当落日・入金期限は${clubs.join('・') || '各会員サービス'}のマイページで必ずご確認ください`, '');
  lines.push('ほかの予定（申込開始・当落など）はカレンダーで', calendarUrl, '');
  lines.push('日時は公式ページの記載を元にしています。申込前に必ずリンク先で確かめてください（すみれ手帖は非公式です）');
  return lines.join('\n').slice(0, 4900);
}

const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// 公式リセールの購入期間（公式の記載：一般前売開始日の3日後から、ご観劇日の前日まで）
// 一般前売の発売日がわかる公演だけ出す。終わりは公演期間の最終日の前日（その日の公演分まで）
export function resaleWindow(ev) {
  if (!ev.sale) return null;
  return { start: addDays(ev.sale.slice(0, 10), 3), end: ev.run?.end ? addDays(ev.run.end, -1) : null };
}
