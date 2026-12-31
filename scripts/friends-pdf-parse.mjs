// 宝塚友の会「チケット先行販売のお知らせ」PDF（毎月1日ごろ更新）の1ページ目の表から、先の回まで日程を取り出す。
// ニュースが出る前の回も載っているので、カレンダーに「予定」として出す（時刻は載っていない）。
// 入力は PDF の文字の一覧 [{ s: 文字, x, y: 上からの位置, w: 幅, h: 文字の大きさ }]（friends-pdf.mjs の extractItems）。
// 文字の大きさで見分ける：会場の見出し 11前後／組 8〜12／日付 8／公演名 6〜7／ふりがな 3〜4。
// 表の形が変わって読めないときは、推測で埋めずに例外を投げる（呼び出し側で前の内容を残す）。

export const PDF_URL = 'https://kageki.hankyu.co.jp/friends/pdf/schedule.pdf';

const z2 = (n) => String(n).padStart(2, '0');
const near = (a, b, d) => Math.abs(a - b) <= d;
// 日本語どうしの間の空白だけ消す（「宝 塚 バウホール」→「宝塚バウホール」、「Kanadevia Hall」はそのまま）
const squeeze = (s) => s.replace(/\s+/g, ' ').trim().replace(/(?<=[^\x00-\x7f])\s+(?=[^\x00-\x7f])/g, '');
const TROUPE = /^(花組|月組|雪組|星組|宙組|専科|宝塚音楽学校)$/;
const TILDE = /^[〜～]$/;

// 「1/9」→ PDF の発行年月から年を決める（12月発行で「1月」なら翌年）
function md(str, baseY, baseM) {
  const m = str.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m) throw new Error(`日付として読めない: ${str}`);
  const y = +m[1] < baseM - 6 ? baseY + 1 : baseY;
  return `${y}-${z2(m[1])}-${z2(m[2])}`;
}

export function parseFriendsPdf(items) {
  const it = items.map((o) => ({ ...o, s: String(o.s) })).filter((o) => o.s.trim());
  // 発行日は右上の大きい字（公演期間の小さい字「2027.3.20」と取り違えない）
  const issuedItem = it.filter((o) => o.y < 260 && o.h >= 9 && /^20\d\d\.\d{1,2}\.\d{1,2}$/.test(o.s.replace(/\s/g, ''))).sort((a, b) => b.h - a.h)[0];
  if (!issuedItem) throw new Error('発行日（例 2026.12.1）が見つからない');
  const [baseY, baseM, baseD] = issuedItem.s.replace(/\s/g, '').split('.').map(Number);
  const issued = `${baseY}-${z2(baseM)}-${z2(baseD)}`;

  const venues = it.filter((o) => /^▼/.test(o.s)).map((o) => ({ y: o.y, name: squeeze(o.s.replace(/^▼/, '')) })).sort((a, b) => a.y - b.y);
  if (venues.length < 3) throw new Error(`会場の見出しが少ない（${venues.length}）`);
  const venueAt = (y) => [...venues].reverse().find((v) => v.y < y - 2)?.name;

  const labels = it.filter((o) => o.x < 75 && o.h >= 7.5 && TROUPE.test(o.s.replace(/\s/g, '')))
    .map((o) => ({ y: o.y, troupe: o.s.replace(/\s/g, ''), venue: venueAt(o.y) }));
  if (!labels.length) throw new Error('組の見出しが見つからない');
  // その文字に一番近い行（同じ会場の中で、上下20以内）
  const rowOf = (o, dist = 20) => {
    let best = null;
    for (const l of labels) {
      if (l.venue !== venueAt(o.y) || !near(l.y, o.y, dist)) continue;
      if (!best || Math.abs(l.y - o.y) < Math.abs(best.y - o.y)) best = l;
    }
    return best;
  };

  const events = [];
  for (const row of labels) {
    const mine = it.filter((o) => rowOf(o) === row);

    // 日付：大きさ8・表の右側。「1 / 1 0」や「1」「/」「2」のように分かれていたら、つなげる
    const frags = mine.filter((o) => o.x >= 195 && o.h >= 7.5 && o.h <= 9.5 && /^[\d\s/]+$/.test(o.s)).sort((a, b) => a.x - b.x);
    const dates = [];
    for (const f of frags) {
      const prev = dates[dates.length - 1];
      const joined = prev && (prev.s + f.s).replace(/\s/g, '');
      if (prev && f.x - (prev.x + prev.w) < 7 && /^\d{1,2}(\/\d{0,2})?$/.test(joined) && !/^\d{1,2}\/\d{1,2}$/.test(prev.s.replace(/\s/g, ''))) {
        prev.s = joined; prev.w = f.x + f.w - prev.x;
      } else dates.push({ s: f.s.replace(/\s/g, ''), x: f.x, w: f.w });
    }
    const tildes = mine.filter((o) => o.x >= 195 && TILDE.test(o.s.trim()));
    dates.forEach((d, i) => {
      const nextX = dates[i + 1]?.x ?? Infinity;
      d.open = tildes.some((t) => t.x > d.x && t.x < nextX && t.x - (d.x + d.w) < 45); // 「12/9〜」のように〜が付く＝結果照会・発売
    });

    // 公演期間（左の小さい字）「2027.2.13 〜 3.28」「2027.4.11 〜 17」「2027.1.12」
    const runParts = mine.filter((o) => o.x < 95 && o.h <= 7).sort((a, b) => a.x - b.x).map((o) => o.s.trim());
    const runText = runParts.join('');
    const rm = runText.match(/(20\d\d)\.(\d{1,2})\.(\d{1,2})(?:[〜～](?:(\d{1,2})\.)?(\d{1,2}))?/);
    if (!rm) throw new Error(`${row.venue} ${row.troupe}：公演期間が読めない（${runText}）`);
    const rs = `${rm[1]}-${z2(rm[2])}-${z2(rm[3])}`;
    let re = rs;
    if (rm[5]) {
      const em = rm[4] ? +rm[4] : +rm[2];
      re = `${em < +rm[2] ? +rm[1] + 1 : rm[1]}-${z2(em)}-${z2(rm[5])}`;
    }

    // 公演名（大きさ6〜7・ふりがなは除く）
    const show = (mine.filter((o) => o.x >= 95 && o.x < 200 && o.h >= 5.5 && o.h < 7.5 && !TILDE.test(o.s.trim()))
      .sort((a, b) => (near(a.y, b.y, 2) ? a.x - b.x : a.y - b.y)).map((o) => o.s.trim()).join('')).replace(/\s+/g, ' ');
    if (!show) throw new Error(`${row.venue} ${row.troupe}：公演名が読めない`);

    // 並び方：［申込開始, 申込締切, 結果照会〜］を回の数だけ、最後に［一般前売〜］（無い公演もある）
    const big = /^(宝塚大劇場|東京宝塚劇場)$/.test(row.venue);
    const base = { troupe: row.troupe, venue: row.venue, show, run: { start: rs, end: re } };
    let i = 0;
    const rounds = [];
    while (i + 2 < dates.length && !dates[i].open && !dates[i + 1].open && dates[i + 2].open) {
      rounds.push({ apply: { start: md(dates[i].s, baseY, baseM), end: md(dates[i + 1].s, baseY, baseM) }, result: md(dates[i + 2].s, baseY, baseM), sale: null });
      i += 3;
    }
    const round = rounds.length;
    // 大劇場・東京宝塚劇場と、2回以上ある公演は「第N抽選」。1回だけの公演は「抽選」（公式の表の見出しどおり）
    rounds.forEach((r, k) => events.push({ ...base, channel: '友の会 ' + (big || round > 1 ? `第${k + 1}抽選` : '抽選'), ...r }));
    const rest = dates.slice(i);
    if (rest.length === 1 && rest[0].open) {
      events.push({ ...base, channel: '一般前売', apply: null, result: null, sale: md(rest[0].s, baseY, baseM) });
    } else if (rest.length) {
      throw new Error(`${row.venue} ${row.troupe}：日付の並びが読めない（${dates.map((d) => d.s + (d.open ? '〜' : '')).join(' ')}）`);
    }
    if (!round && !rest.length) throw new Error(`${row.venue} ${row.troupe}：日付が1つもない`);
  }

  for (const e of events) {
    e.id = `friends-pdf:${e.venue}:${e.troupe}:${e.channel}:${e.apply?.start ?? e.sale}`;
    e.url = PDF_URL;
    e.planned = true;
    // 申込締切が開始より前・結果照会が締切より前、などはおかしいので止める
    const seq = [e.apply?.start, e.apply?.end, e.result].filter(Boolean);
    if (seq.some((d, k) => k && d < seq[k - 1])) throw new Error(`${e.id}：日付の順番がおかしい`);
  }
  return { issued, events };
}

// カレンダー用：ニュースから取った正式な日程（schedule.json）と同じ回は、PDF の予定を出さない
// 同じ回＝同じ組・会場の名前の頭4文字が同じ（「東京国際フォーラム ホールC」と「東京国際フォーラム」）・申込開始日（一般前売は発売日）が同じ日
export function mergePlanned(events, planned) {
  const key = (e) => `${e.troupe}|${String(e.venue ?? '').replace(/\s/g, '').slice(0, 4)}|${e.apply?.start?.slice(0, 10) ?? ''}|${e.sale?.slice(0, 10) ?? ''}`;
  const byKey = new Map(planned.map((p) => [key(p), p]));
  const used = new Set();
  const name = (x) => String(x.show ?? '').normalize('NFKC').replace(/\s/g, '').match(/『[^』]+』/)?.[0];
  const sameShow = (e) => {
    const c = planned.filter((p) => p.troupe === e.troupe && name(p) && name(p) === name(e) && key({ ...p, venue: '' }) === key({ ...e, venue: '' }));
    return c.length === 1 ? c[0] : undefined;
  };
  // 友の会の当落（結果照会）は公式ニュースに載らないので、同じ回が PDF にあればその日を補う
  const out = events.map((e) => {
    // ニュースに会場がない回（トークイベントなど）は、組・日付・演目名が同じ予定が1つだけなら同じ回とみなす
    const p = byKey.get(key(e)) ?? (e.venue ? undefined : sameShow(e));
    if (!p) return e;
    used.add(key(p));
    if (!e.venue) e = { ...e, venue: p.venue, run: e.run ?? p.run };
    return !e.result && p.result ? { ...e, result: p.result, resultFrom: 'friends-pdf' } : e;
  });
  return [...out, ...planned.filter((p) => !used.has(key(p)))];
}
