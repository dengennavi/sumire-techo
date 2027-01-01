// 申込・当落・入金の管理（planner.html）と、買い方（start.html）の日程の計算。画面の部品も少し
// 日程は「外れた…」ページ（hazure.html）と同じ読み方：mergePlanned → buildShows → nextChances
import { buildShows, nextChances, jstDay } from "./next-chance.mjs";
import { mergePlanned } from "./friends-pdf-parse.mjs";
const DAY = 864e5, W = "日月火水木金土";
export { jstDay };
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const addDay = (d, n) => new Date(Date.parse(d.slice(0, 10) + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
// 日本時間として読む。時刻のない日付は、開始＝その日の0時、終わり＝その日の終わり
const tz = (s, t) => Date.parse(s.length === 10 ? `${s}T${t}+09:00` : s.length === 16 ? s + "+09:00" : s);
export const startMs = (s) => tz(s, "00:00:00");
export const endMs = (s) => tz(s, "23:59:59");
export const fmt = (s) => { if (!s) return ""; const x = new Date(s.slice(0, 10) + "T00:00:00Z"); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}（${W[x.getUTCDay()]}）${s.length > 10 ? s.slice(11, 16) : ""}`; };

// 日程 ------------------------------------------------------------------
const kindOf = (channel) => (channel.startsWith("友の会") ? "friends" : channel.startsWith("共通ID") ? "idplus" : "sale");
// 公演ごとの日程を、申込・発売の1回ずつにばらす（終わった回も含む。同じ回は1つ）
export function roundsOf(events, plan = [], extra = []) {
  const out = new Map();
  for (const s of buildShows(mergePlanned(events, plan), extra)) {
    const all = [...nextChances(s, 0, true).chances, ...nextChances(s, 0, false).chances.filter((c) => c.kind === "apply")];
    for (const c of all) {
      if (c.kind === "resale") continue;
      const kind = kindOf(c.channel), day = (c.start ?? c.end).slice(0, 10);
      const src = s.events.filter((e) => e.apply && kindOf(e.channel) === kind && (e.apply.start ?? e.apply.end).slice(0, 10) === day);
      const id = `${s.key}|${kind}|${day}`;
      if (!out.has(id)) out.set(id, { id, key: s.key, kind, channel: c.channel, troupe: s.troupe, show: s.show, venue: s.venue, run: s.run, start: c.start, end: kind === "sale" ? null : c.end, result: src.find((e) => e.result)?.result ?? null, planned: kind !== "sale" && src.every((e) => e.planned), seller: c.seller ?? null, conflict: !!c.conflict });
    }
  }
  return [...out.values()];
}
// 画面用：3つのデータを読む。予定と前売日は読めなくても止めず、missing で知らせる
export async function loadRounds() {
  const j = async (f) => { const r = await fetch("data/" + f, { cache: "no-cache" }); if (!r.ok) throw new Error(f + " " + r.status); return r.json(); };
  const [sch, plan, extra] = await Promise.all([j("schedule.json"), j("friends-plan.json").catch(() => null), j("ticket-extra.json").catch(() => null)]);
  const upd = [sch.updated, plan?.updated].filter(Boolean).map((x) => Date.parse(x));
  return { rounds: roundsOf(sch.events, plan?.events, extra?.shows), updated: upd.length ? Math.max(...upd) : 0, checked: extra?.checked ?? null, missing: !plan || !extra };
}
export function dataNote(d, now) {
  const old = d.updated ? Math.floor((now - d.updated) / DAY) : 0;
  return (d.missing ? `<div class="note">一部の日程を読み込めませんでした。抜けがあります。時間をおいて開き直してください。</div>` : "")
    + (old >= 14 ? `<div class="note">日程データが${old}日間変わっていません。新しい日程が抜けているおそれがあるので、公式サイトもご確認ください。</div>` : "");
}
export const dataDates = (d) => `（${[d.updated && `日程データが最後に変わった日：${fmt(jstDay(d.updated))}`, d.checked && `前売日を公式で確認した日：${fmt(d.checked)}`].filter(Boolean).join("、")}）`;

const STAGES = ["white", "bronze", "silver", "gold"], NAMES = { white: "ホワイト", bronze: "ブロンズ", silver: "シルバー", gold: "ゴールド" };
const BIG = /^(宝塚大劇場|東京宝塚劇場)$/;
// 友の会の抽選で、その回に申し込めるもの（会員ガイド p.8・10・13〜15）。
// 通常公演は全ステージが第1〜第3抽選に申し込める。対象公演だけ、第1=ゴールド、第2=シルバー以上、第3=全員
export function lotteryRule(r, stage) {
  const n = +(r.channel.match(/第(\d)抽選/) ?? [])[1];
  if (r.kind !== "friends" || !BIG.test(r.venue ?? "") || !(n >= 1 && n <= 3)) return null;
  const need = [3, 2, 0][n - 1], have = STAGES.indexOf(stage);
  return { max: n === 3 ? 6 : 4, special: need === 0 ? true : have < 0 ? null : have >= need, who: ["ゴールドだけ", "シルバーとゴールドだけ", "どのステージでも"][n - 1], stage: NAMES[stage] ?? "",
    seats: n === 1 ? "SS席だけ。1公演1枚まで。" : `${r.venue === "東京宝塚劇場" ? "S・A・B席" : "S＋・S・A・B席"}と、前の回で残った席。同じ席種で2枚まで${n === 2 ? "（対象公演は1枚まで）" : ""}。` };
}
export const canUse = (r, member) => r.kind === "sale" || r.kind === member;
// これからの申込・発売。受付中が先、あとは日付順
export function upcoming(rounds, { member, troupes = [] }, now) {
  return rounds.filter((r) => canUse(r, member) && (!troupes.length || troupes.includes(r.troupe)) && endMs(r.end ?? r.start) >= now)
    .map((r) => ({ r, open: r.kind !== "sale" && (!r.start || startMs(r.start) <= now) }))
    .map((x) => ({ ...x, at: x.open ? x.r.end : x.r.start }))
    .sort((a, b) => b.open - a.open || startMs(a.at) - startMs(b.at));
}

// 友の会の引落しの概算（会員ガイド p.12）：購入確定（申込最終日の概ね2日後）→15日締切→翌月10日ごろ。
// 確定が15日の前後なら、どちらの月になるか分からないので2つ返す
export function debitGuess(applyEnd) {
  const c = addDay(applyEnd, 2), d = +c.slice(8);
  const tenth = (add) => new Date(Date.UTC(+c.slice(0, 4), +c.slice(5, 7) - 1 + add, 10)).toISOString().slice(0, 10);
  return d >= 14 && d <= 17 ? [tenth(1), tenth(2)] : [tenth(d <= 15 ? 1 : 2)];
}

// 管理表 ----------------------------------------------------------------
export const statesOf = (kind) => (kind === "sale" ? [["plan", "買う予定"], ["paid", "買えた"], ["lost", "買えなかった"]]
  : [["plan", "申込予定"], ["applied", "申込済み"], ["won", "当選（支払いを確認中）"], ["paid", "支払い・引落しを確認済み"], ["lost", "落選"]]);

// 次にすること。late=過ぎている、check=日にちを自分で確かめる必要がある
export function nextAction(a, now) {
  if (a.state === "lost") return null;
  if (a.state === "plan" && a.kind === "sale") return endMs(a.start) < now ? { at: a.start, text: "発売日を過ぎました。買えたか記録しましょう", late: true } : { at: a.start, text: startMs(a.start) > now ? "発売" : "発売日です。公式でご確認ください" };
  if (a.state === "plan") {
    if (endMs(a.end) < now) return { at: a.end, text: "締切を過ぎました。申し込んだか記録しましょう", late: true };
    return a.start && startMs(a.start) > now ? { at: a.start, text: `申込開始（締切 ${fmt(a.end)}）` } : { at: a.end, text: "申込の締切" };
  }
  if (a.state === "applied") return a.result ? { at: a.result, text: startMs(a.result) <= now ? "から当落を確認できます。マイページを見ましょう" : "から当落の確認" } : { at: null, text: "当落の日を、申込先で確かめる" };
  if (a.state === "won") {
    const over = a.payDue && endMs(a.payDue) < now;
    if (a.kind === "friends") return a.payDue ? { at: a.payDue, text: over ? "引落し日を過ぎました。口座を確かめましょう" : "口座引落し。残高を確かめる", late: over } : { at: null, text: "引落し日と金額を、マイページとご利用代金明細書で確かめる", check: true, guess: debitGuess(a.end) };
    return a.payDue ? { at: a.payDue, text: over ? "支払期限を過ぎています。すぐに申込先で確かめましょう" : "支払いの期限", late: over } : { at: null, text: "支払期限を、すぐに申込先のマイページなどで確かめて、下に入れる", check: true };
  }
  const see = a.seeAt.find((s) => s.slice(0, 10) >= jstDay(now));
  return see ? { at: see, text: "観劇日" } : null;
}
// 過ぎたもの → 期限を確かめるもの → 日付順 → することがないもの
export function sortRows(apps, now) {
  const k = (n) => (!n ? Infinity : n.late ? -2 : n.check && !n.guess ? -1 : n.at ?? n.guess?.[0] ? startMs(n.at ?? n.guess[0]) : 9e15);
  return apps.map((a) => ({ a, n: nextAction(a, now) })).sort((x, y) => { const p = k(x.n), q = k(y.n); return p === q ? 0 : p - q; });
}
// 外れた行に、同じ公演の次の申込・発売を出す
export function nextRound(a, rounds, member, now) {
  const r = a.state === "lost" && a.key ? rounds.find((x) => x.id === a.id) : null;
  return r ? upcoming(rounds.filter((x) => x.key === r.key && x.id !== r.id && startMs(x.start ?? x.end) > startMs(a.start ?? a.end)), { member }, now)[0]?.r ?? null : null;
}

// 観劇日の重なり（今日から先・落選を除く・違う行どうし）
export function seeConflicts(apps, now) {
  const m = new Map();
  for (const a of apps) if (a.state !== "lost") for (const s of a.seeAt) {
    const d = s.slice(0, 10); if (d >= jstDay(now)) m.set(d, [...(m.get(d) ?? []), { id: a.id, title: a.title, at: s }]);
  }
  return [...m].filter(([, l]) => new Set(l.map((x) => x.id)).size > 1).sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, items]) => ({ day, items }));
}
// まだ申し込んでいない締切・発売が、同じ日に2つ以上ある日
export function busyDays(apps, now) {
  const m = new Map();
  for (const a of apps) {
    const s = a.end ?? a.start; if (a.state !== "plan" || !s || endMs(s) < now) continue;
    m.set(s.slice(0, 10), [...(m.get(s.slice(0, 10)) ?? []), `${a.title}（${a.channel}）`]);
  }
  return [...m].filter(([, l]) => l.length > 1).sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, titles]) => ({ day, titles }));
}

const copy = (r) => ({ key: r.key, kind: r.kind, channel: r.channel, title: `${r.troupe} ${r.show}`, venue: r.venue, start: r.start, end: r.end, result: r.result });
export const toApp = (r) => ({ id: r.id, ...copy(r), payDue: null, seeAt: [], state: "plan", moved: false, unmatched: false });
export const customApp = (id, title, end, result) => ({ id: "my-" + id, key: null, kind: "other", channel: "自分で追加", title, venue: null, start: null, end, result: result || null, payDue: null, seeAt: [], state: "plan", moved: false, unmatched: false });
// 保存した行を最新の日程に合わせる。同じ日の回が無ければ、同じ公演・同じ名前の回が1つだけのときに移す（moved）
export function refresh(a, rounds, now) {
  if (!a.key) return a;
  const same = rounds.find((r) => r.id === a.id);
  if (same) return { ...a, ...copy(same), result: same.result ?? a.result, unmatched: false };
  const l = rounds.filter((r) => r.key === a.key && r.kind === a.kind && r.channel === a.channel);
  if (l.length === 1 && a.state === "plan") return { ...a, id: l[0].id, ...copy(l[0]), moved: true, unmatched: false };
  return { ...a, unmatched: endMs(a.end ?? a.start) >= now };
}
export function refreshAll(apps, rounds, now) {
  const seen = new Set();
  return apps.map((a) => refresh(a, rounds, now)).filter((a) => !seen.has(a.id) && seen.add(a.id));
}
// 端末から読んだ値の形を確かめる（壊れていても画面を止めない）
export function cleanApps(v) {
  const d = (s) => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(\+09:00)?)?$/.test(s) && !Number.isNaN(startMs(s)) ? s : null);
  const t = (s) => (typeof s === "string" ? s : null);
  return (Array.isArray(v) ? v : []).filter((a) => a && typeof a === "object" && t(a.id) && t(a.title)).map((a) => {
    const kind = ["friends", "idplus", "sale", "other"].includes(a.kind) ? a.kind : "other";
    return { id: a.id, key: t(a.key), kind, channel: t(a.channel) ?? "", title: a.title, venue: t(a.venue), start: d(a.start), end: d(a.end), result: d(a.result), payDue: d(a.payDue), seeAt: (Array.isArray(a.seeAt) ? a.seeAt : []).map(d).filter(Boolean).sort(), state: statesOf(kind).some(([k]) => k === a.state) ? a.state : "plan", moved: a.moved === true, unmatched: false };
  }).filter((a) => (a.kind === "sale" ? a.start : a.end));
}

// 画面の部品 --------------------------------------------------------------
export const chips = (name, opts, cur) => `<div class="row">${opts.map(([v, t]) => `<button type="button" class="chip" data-${name}="${esc(v)}" aria-pressed="${Array.isArray(cur) ? cur.includes(v) : cur === v}">${esc(t)}</button>`).join("")}</div>`;
// 描き直しても、押したボタンに位置を戻す
export function render(el, html) {
  const a = document.activeElement, d = a && el.contains(a) ? Object.entries(a.dataset)[0] : null; el.innerHTML = html;
  if (d) [...el.querySelectorAll(`[data-${d[0]}]`)].find((x) => x.dataset[d[0]] === d[1])?.focus({ preventScroll: true });
}
