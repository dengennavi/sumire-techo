// 「外れた…」ページ用：同じ公演で、まだ残っている申込・販売を日付順に出す（計算だけ。画面は hazure.html）
// 材料：schedule.json（ニュース）＋ friends-plan.json（友の会PDF）＋ ticket-extra.json（公式の公演ページを手で確認した前売日とリセール欄の有無）
const DAY = 864e5;
const dayAdd = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const jstDay = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
// 時刻のない日付は、開始＝その日の0時、終わり＝その日の終わりとして扱う（画面には「時刻は公式で確認」と出す）
const startMs = (s) => Date.parse(s.length > 10 ? s : s + "T00:00:00+09:00");
const endMs = (s) => Date.parse(s.length > 10 ? s : s + "T23:59:59+09:00");
const norm = (s) => String(s ?? "").normalize("NFKC").replace(/[\s・]/g, "");
// 劇場名の表記ちがい（「・」と「･」、「ホールC」やカッコ書きの有無）をそろえる
const place = (v) => norm(v).replace(/\(.*$/, "").replace(/ホールC$/, "");
// 演目名は副題の有無で変わるので使わず、組・劇場・初日で同じ公演とみなす
export const showKey = (e) => [e.troupe, place(e.venue), e.run?.start ?? ""].join("|");
// 別の劇場の同じ演目を探すときは、最初の『』だけで比べる
const title = (s) => norm(String(s ?? "").match(/『[^』]*』/)?.[0] ?? s);

// 公演ごとにまとめる。events = mergePlanned 済みの日程、extra = ticket-extra.json の shows
export function buildShows(events, extra = []) {
  const m = new Map();
  const get = (e) => {
    const key = showKey(e);
    if (!m.has(key)) m.set(key, { key, troupe: e.troupe, show: e.show, venue: e.venue, run: e.run, events: [], extra: null });
    return m.get(key);
  };
  for (const e of events) {
    let x = e;
    // 会員限定イベントのニュースには会場と開催日が無い。PDFの同じ回（組・申込開始日・題名）から補う
    if (!e.run?.end && e.show && e.apply?.start) {
      const p = events.find((o) => o.planned && o.run?.end && o.troupe === e.troupe && o.apply?.start?.slice(0, 10) === e.apply.start.slice(0, 10) && norm(o.show).includes(norm(e.show)));
      if (p) x = { ...e, venue: p.venue, run: p.run };
    }
    if (x.show && x.run?.end) get(x).events.push(x);
  }
  for (const x of extra) get(x).extra = x;
  return [...m.values()];
}

// まだ終わっていない公演の一覧
export function openShows(shows, now) {
  const today = jstDay(now);
  return shows.filter((s) => s.run.end >= today).sort((a, b) => (a.run.start < b.run.start ? -1 : a.run.start > b.run.start ? 1 : 0));
}

const forWho = (channel) => (channel.startsWith("友の会") ? "member" : channel.startsWith("共通ID") ? "idplus" : "all");

// 友の会の抽選・共通ID＋先行。ニュースとPDFの両方にある同じ回は、ニュースの方（時刻つき）だけにする
function applies(s) {
  const l = s.events.filter((e) => e.apply?.end);
  const same = (a, b) => forWho(a.channel) === forWho(b.channel) && (a.apply.start ?? a.apply.end).slice(0, 10) === (b.apply.start ?? b.apply.end).slice(0, 10);
  const t = s.extra?.applyTime;
  const at = (d, h) => (d && d.length === 10 && h ? `${d}T${h}+09:00` : d);
  return l.filter((e) => !e.planned || !l.some((o) => !o.planned && same(o, e)))
    .map((e) => (e.planned && t && forWho(e.channel) === "member" ? { ...e, apply: { start: at(e.apply.start, t[0]), end: at(e.apply.end, t[1]) } } : e));
}

// 一般前売の開始。同じ日なら時刻のある方を使う。日が食い違うときは早い方を出し、conflict を付ける
export function saleOf(s) {
  const l = [s.extra?.sale, ...s.events.map((e) => e.sale)].filter(Boolean);
  if (!l.length) return null;
  const first = l.map((x) => x.slice(0, 10)).sort()[0];
  return { at: l.find((x) => x.length > 10 && x.startsWith(first)) ?? first, conflict: l.some((x) => !x.startsWith(first)) };
}

// 手で確認した一般前売日（ticket-extra.json）を日程に足す。カレンダー・.ics・LINEの朝の便で使う
// 同じ公演の発売日がもうあれば、行は増やさず、その行に時刻などを補う（id はそのまま＝登録済みのカレンダーで二重にならない）
// 発売日が食い違うときは saleOf と同じく早い方にし、conflict を付ける
export function addSales(events, extra = []) {
  let out = [...events];
  for (const x of extra) {
    if (!x.sale || !x.troupe || !x.venue) continue;
    const day = x.sale.slice(0, 10);
    const same = (e) => e.sale && e.troupe === x.troupe && (e.venue
      ? place(e.venue) === place(x.venue) && (e.sale.slice(0, 10) === day || (!!e.run?.start && e.run.start === x.run?.start))
      : title(e.show) === title(x.show) && e.sale.slice(0, 10) === day);
    const more = { seller: x.seller ?? null, page: x.source, ...(x.webSoldOut ? { webSoldOut: x.webSoldOut } : {}) };
    const l = out.filter(same);
    if (!l.length) {
      out.push({ id: `ticket-page:${place(x.venue)}:${x.troupe}:一般前売:${x.run?.start ?? day}`, url: x.source, troupe: x.troupe, show: x.show, venue: x.venue, run: x.run ?? null, channel: "一般前売", apply: null, result: null, sale: x.sale, fromPage: true, ...more });
      continue;
    }
    // ニュースとPDFの両方にあればニュースの行だけ残す
    const keep = l.find((e) => !e.planned) ?? l[0], cur = keep.sale.slice(0, 10);
    let e = { ...keep, ...more };
    if (cur !== day) e = { ...e, sale: day < cur ? x.sale : keep.sale, conflict: true };
    else if (keep.sale.length === 10 && x.sale.length > 10) e = { ...e, sale: x.sale, ...(keep.planned ? { planned: false, fromPage: true, url: x.source } : {}) };
    out = out.filter((o) => o === keep || !l.includes(o)).map((o) => (o === keep ? e : o));
  }
  return out;
}

// member = 友の会の会員か。chances = その人が申し込める・買えるもの（件数に数える）
export function nextChances(s, now, member) {
  const today = jstDay(now), chances = [];
  let others = 0; // 会員の種類がちがって申し込めない回の数
  for (const e of applies(s)) {
    if (endMs(e.apply.end) < now) continue;
    // 友の会と共通ID＋は同時に入れない（公式）
    if ((forWho(e.channel) === "member") !== member) { others++; continue; }
    const open = !e.apply.start || startMs(e.apply.start) <= now;
    chances.push({ kind: "apply", open, at: open ? e.apply.end : e.apply.start, start: e.apply.start, end: e.apply.end, channel: e.channel });
  }
  const sale = saleOf(s), soldOut = s.extra?.webSoldOut ?? null;
  // 発売日を過ぎても消さず「発売中」にする（残席は公式で確認）。予定枚数終了のお知らせが出た公演は数えない
  if (sale && !soldOut) {
    const open = startMs(sale.at) <= now;
    chances.push({ kind: "sale", open, at: open ? s.run.end : sale.at, start: sale.at, conflict: sale.conflict, seller: s.extra?.seller ?? null, channel: "一般前売" });
  }
  // 公式リセール：一般前売の3日後から、公演日の前日23:59まで。公式の公演ページにリセール欄があると確認した公演だけ出す
  const resale = s.extra?.resale ?? "unknown";
  if (resale === "listed" && sale) {
    const start = dayAdd(sale.at.slice(0, 10), 3), end = dayAdd(s.run.end, -1), open = start <= today;
    if (end >= today) chances.push({ kind: "resale", open, at: open ? end : start, start, end, channel: "公式リセール" });
  }
  const rank = (x) => (x.open ? { apply: 0, sale: 1, resale: 2 }[x.kind] : 3);
  chances.sort((a, b) => rank(a) - rank(b) || startMs(a.at) - startMs(b.at));
  return { chances, others, saleKnown: !!sale, soldOut, resale };
}

// カレンダー（calendar.html）用：一般前売の発売日がわかる公演の「公式リセール」の行。扱いは nextChances・hazure.html と同じ
// listed＝開始日を出す / none＝出さない / unknown・データにない公演＝sure:false（あると言い切らない）。イベントで未確認なら出さない
export function resaleRows(events, extra, now) {
  const today = jstDay(now), shows = buildShows(events, extra), m = new Map();
  for (const e of events) {
    if (!e.sale) continue;
    const s = shows.find((x) => x.events.includes(e)) ?? null, resale = s?.extra?.resale ?? "unknown";
    if (resale === "none" || (resale !== "listed" && isEvent(e))) continue;
    if (s && dayAdd(s.run.end, -1) < today) continue;
    const key = s?.key ?? e.id;
    if (!m.has(key)) m.set(key, { at: dayAdd((s ? saleOf(s).at : e.sale).slice(0, 10), 3), sure: resale === "listed", key: s?.key ?? null, e });
  }
  return [...m.values()];
}

// 抽選か販売がもう始まった公演（＝外れた人がいる公演）か
export const begun = (s, now) => applies(s).some((e) => e.apply.start && startMs(e.apply.start) <= now) || (saleOf(s) ? startMs(saleOf(s).at) <= now : false);
export const isEvent = (s) => /トークスペシャル|ステージトーク|文化祭/.test(norm(s.show));

// 同じ演目の別の劇場（例：宝塚で外れた人に東京を出す）
export function otherVenues(shows, key, now) {
  const l = openShows(shows, now), me = l.find((s) => s.key === key);
  return me ? l.filter((s) => s.key !== key && s.troupe === me.troupe && title(s.show) === title(me.show)) : [];
}
