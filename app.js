import { RULES } from "./rules.js";
import { calc, planTo, nextAggregation } from "./calc.js";
import { CONFIG } from "./config.js";
import { COSTS, COST_MAX, money, entryCosts, yearCosts, yearsOf, undatedCosts, monthGrid, shiftMonth, createStore, findEntry, validBackup } from "./scripts/techo.mjs";

// ---------- 保存（端末内のみ） ----------
const KEY = "sumire-techo-v1";
const defaults = () => ({ troupe: "sora", calc: { tomoJoin: true }, plan: {}, log: [], checklist: {}, customItems: [], line: null });
// 保存は必ず change() を通す。直前に読み直し、自分が変えた所だけを重ねるので、ほかの画面の記録を消さない
const store = createStore({ key: KEY, storage: () => localStorage, defaults });
let S = store.state, refresh = null; // refresh = 今の画面を、書きかけを消さずに描き直す処理
function change(fn) {
  const done = store.change(fn);
  S = store.state; saveNotice(store.failed);
  return done;
}
function sync() { if (store.sync()) { S = store.state; applyTheme(); refresh?.(); } }
function saveNotice(on) {
  const old = document.getElementById("saveErr");
  if (!on) { old?.remove(); return; }
  if (old) return;
  const b = document.createElement("div");
  b.id = "saveErr"; b.className = "saveErr"; b.setAttribute("role", "alert");
  b.innerHTML = "<b>保存できませんでした</b><br>この画面を閉じると、いまの変更は消えます。端末の空き容量と、ブラウザの設定をご確認ください。";
  document.body.append(b);
}
addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) sync(); });
addEventListener("pageshow", (e) => { if (e.persisted) sync(); });

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const yen = (v) => Number(v).toLocaleString("ja-JP") + "円";
const num = (v) => Number(v).toLocaleString("ja-JP");
const md = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
// 日本時間の今日 "YYYY-MM-DD"（海外で開いても、公演の日付とずれないように）
export const todayStr = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const TROUPES = { hana: "花組", tsuki: "月組", yuki: "雪組", hoshi: "星組", sora: "宙組" };

// ---------- テーマ ----------
function applyTheme() {
  document.documentElement.dataset.t = S.troupe;
  document.querySelectorAll(".troupes button").forEach((b) => b.setAttribute("aria-checked", b.dataset.t === S.troupe));
  const c = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  $('meta[name="theme-color"]').content = c;
}
document.querySelectorAll(".troupes button").forEach((b) => b.setAttribute("role", "radio"));
$(".troupes").addEventListener("click", (e) => {
  const t = e.target.closest("button")?.dataset.t; if (!t) return;
  change((s) => { s.troupe = t; }); applyTheme(); refresh?.();
});
$("#rulesInfo").innerHTML = `計算ルール：<a href="${RULES.source}" target="_blank" rel="noopener">公式カスタマープログラム</a>を ${RULES.checkedAt} に確認した内容に基づきます（v${RULES.version}）。`;

// ---------- ルーティング ----------
const views = { home, calc: calcView, log: logView, guide, day: dayView, member, backup };
function route() {
  const v = (location.hash.slice(1) || "home").split("?")[0];
  const fn = views[v] || home;
  // 入れ物ごと作り直す。使い回すと、開くたびに押したときの処理が重なり、金額が二重に入る
  const old = $("#app"), el = old.cloneNode(false);
  old.replaceWith(el);
  refresh = null;
  fn(el);
  document.querySelectorAll(".tabs a").forEach((a) => (a.dataset.v === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  window.scrollTo(0, 0);
}
addEventListener("hashchange", route);

// ---------- 新年のあいさつ（日本時間 2027/1/1 0:00 〜 1/7 の終わりまで。期間外は何も出ない） ----------
const NY_FROM = Date.parse("2027-01-01T00:00:00+09:00"), NY_TO = Date.parse("2027-01-08T00:00:00+09:00");
function newYear() {
  const t = Date.now();
  if (t < NY_FROM || t >= NY_TO) return "";
  return `<section class="newyear" aria-label="新年のごあいさつ">
      <div class="ny-year">2027</div>
      <div class="ny-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <h2>新しい年の、幕が上がりました</h2>
      <p>あけましておめでとうございます。</p>
      <p>花・月・雪・星・宙<br>五つの組の舞台に、今年もたくさんの<br>夢ときらめきがあふれますように。</p>
      <p>大階段のまばゆさも、客席でこぼれた涙も、<br>すみれ手帖がそっとお預かりいたします。</p>
      <p>本年もどうぞよろしくお願いいたします。</p>
      <p class="ny-sign">令和九年 元旦　すみれ手帖</p>
    </section>`;
}
// 開いたまま年を越した人にも、0時になったら出す
{
  const wait = NY_FROM - Date.now();
  if (wait > 0 && wait < 86400000) setTimeout(() => { if (["", "#home"].includes(location.hash)) route(); }, wait + 50);
}

// ---------- ホーム ----------
function home(el) {
  const a = nextAggregation(new Date(), RULES);
  const r = calc(S.calc, RULES);
  const todayPlan = S.log.find((x) => x.date === todayStr() && x.planned);
  el.innerHTML = `
    ${newYear()}
    ${todayPlan ? `<a class="btn" href="#day" style="margin-bottom:12px">今日は観劇の日！ 当日モードを開く</a>` : ""}
    <div class="card count">
      <div class="muted">次のタカラット集計日</div>
      <div><span class="big">${a.days}</span> 日後 <b>（${a.date.getFullYear()}/${md(a.date)}）</b></div>
      <div class="small muted">ステージ反映 ${md(a.effective)}（予定）${a.isYearEnd ? "／<b>年度末：3月末でタカラットはリセット（友の会入会分を除く）</b>" : ""}</div>
    </div>
    <h1>今日は何をしますか？</h1>
    <div class="choices">
      <a class="choice" href="#guide"><i>☆</i><span><b>はじめて観劇する</b><span class="muted">チケットの取り方・持ち物・マナー・用語</span></span></a>
      <a class="choice" href="#calc"><i>◆</i><span><b>タカラットを試算する</b><span class="muted">いま <span class="badge st-${r.stage.id}">${r.stage.name}</span> 相当 ${num(r.total)}pt${r.next ? `／${r.next.name}まであと${num(r.toNext)}pt` : ""}</span></span></a>
      <a class="choice" href="#log"><i>✎</i><span><b>観劇手帖をひらく</b><span class="muted">予定と記録 ${S.log.length}件（端末内のみ保存）</span></span></a>
    </div>
    ${memberCta()}
    <h2>こんなときは</h2>
    <div class="choices">
      <a class="choice" href="hazure.html"><i>◇</i><span><b>抽選に外れた</b><span class="muted">同じ公演の、これからの申込と発売日</span></span></a>
      <a class="choice" href="cannot-go.html"><i>↺</i><span><b>行けなくなった</b><span class="muted">公式リセールに出せるか、締切はいつか</span></span></a>
      <a class="choice" href="oya.html"><i>❀</i><span><b>親と観に行く</b><span class="muted">大きな文字の、当日の紙を印刷</span></span></a>
      <a class="choice" href="fukusou.html"><i>✿</i><span><b>何を着ていくか迷う</b><span class="muted">服装チェックと、千秋楽の白い服</span></span></a>
    </div>
    <div class="card"><b>観劇の準備</b>
      <div class="row" style="margin-top:8px"><a class="btn sm ghost" href="hajimete.html">はじめての1日</a><a class="btn sm ghost" href="start.html">チケットの買い方</a><a class="btn sm ghost" href="hajimete.html#erabu">公演をえらぶ</a><a class="btn sm ghost" href="planner.html">申込の管理表</a><a class="btn sm ghost" href="kashikiri.html">貸切公演の探し方</a><a class="btn sm ghost" href="seki.html">席の選び方</a><a class="btn sm ghost" href="mochimono.html">持ち物</a><a class="btn sm ghost" href="opera.html">オペラグラス</a><a class="btn sm ghost" href="nimotsu.html">荷物とロッカー</a><a class="btn sm ghost" href="gekijo.html">段差・車いす</a><a class="btn sm ghost" href="support.html">子連れ・託児</a><a class="btn sm ghost" href="zenjitsu.html">前日のメモ</a><a class="btn sm ghost" href="ensei.html">遠征の宿と費用</a><a class="btn sm ghost" href="gohan.html">ごはんの店</a><a class="btn sm ghost" href="makuai.html">幕間の時間割</a></div>
    </div>
    <div class="card"><b>楽しむ・残す</b>
      <div class="row" style="margin-top:8px"><a class="btn sm ghost" href="sasou.html">誘うカード</a><a class="btn sm ghost" href="miru.html">配信・映画館で観る</a><a class="btn sm ghost" href="card.html">私の観劇カード</a><a class="btn sm ghost" href="sanpo.html">花のみち散歩</a><a class="btn sm ghost" href="print.html">印刷できる紙</a><a class="btn sm ghost" href="overseas.html" lang="en">Tickets for visitors (English)</a><a class="btn sm ghost" href="quiz.html">用語クイズ</a><a class="btn sm ghost" href="tegami.html">ファンレターの宛先</a><a class="btn sm ghost" href="kaimono.html">グッズの買い物メモ</a><a class="btn sm ghost" href="nokosu.html">プログラムと半券</a></div>
    </div>
  `;
  fillCounter(el);
  refresh = () => home(el);
}
function memberCta() {
  if (S.line?.added) return `<div class="card"><b>LINEで集計日のお知らせを受け取り中</b> <span class="muted small">${esc(S.line.nickname || "")}</span><div class="row"><a class="btn sm ghost" href="#member">創立メンバー証を見る</a></div></div>`;
  return `<div class="card"><b>創立メンバー 100名募集中</b><div class="muted small">宝塚の抽選・先行販売が公式に出たら、LINEでお知らせします（無料・いつでも解除OK）。タカラット集計日の約1週間前にもお知らせします。<span data-counter></span></div><div class="row" style="margin-top:8px"><a class="btn" href="#member">LINEで受け取る</a></div></div>`;
}
async function fillCounter(el) {
  const slot = el.querySelector("[data-counter]"); if (!slot || !CONFIG.countUrl) return;
  try {
    const j = await (await fetch(CONFIG.countUrl)).json();
    if (j.count != null) slot.innerHTML = ` <b>残り ${Math.max(0, CONFIG.memberGoal - j.count)} 枠</b>`;
  } catch {}
}

// ---------- 試算 ----------
function calcView(el) {
  const a = nextAggregation(new Date(), RULES);
  const basic = RULES.items.filter((i) => !i.adv), adv = RULES.items.filter((i) => i.adv);
  const field = (it) => {
    const v = S.calc[it.id] ?? "";
    if (it.type === "flag") return `<label class="check"><input type="checkbox" data-k="${it.id}" ${v ? "checked" : ""}><span>${it.label}<br><span class="muted small">${it.note}</span></span></label>`;
    const presets = it.type === "yen" ? `<div class="row">${[5000, 10000, 30000].map((p) => `<button class="chip" data-add="${it.id}" data-v="${p}">+${num(p)}</button>`).join("")}<button class="chip" data-add="${it.id}" data-v="0">クリア</button></div>` : "";
    return `<label for="f-${it.id}">${it.label}${it.type === "yen" ? "（円）" : `（${it.unit}）`}</label>
      <input id="f-${it.id}" type="number" inputmode="numeric" min="0" data-k="${it.id}" value="${esc(v)}" placeholder="0">
      ${presets}<div class="muted small">${it.note}</div>`;
  };
  el.innerHTML = `
    <h1>タカラット試算</h1>
    <p class="muted small">今年度（${a.fiscalYear}年4月〜${a.fiscalYear + 1}年3月）の利用額を入れると即時に計算します。入力は端末内にだけ保存され、外部に送信されません。</p>
    <div class="card" id="result"></div>
    <div class="row" style="margin:-4px 0 12px"><a class="btn sm ghost" id="shareX" target="_blank" rel="noopener" href="#">試算結果をXでシェア</a></div>
    <div class="card">
      <h2 style="margin-top:0">1. 会員情報</h2>${basic.filter((i) => i.type !== "yen").map(field).join("")}
      <h2>2. 今年度の購入額（加算済みの分）</h2>${basic.filter((i) => i.type === "yen").map(field).join("")}
      <details><summary>その他のサービス（タカスク・定期購読など）</summary>${adv.map(field).join("")}</details>
    </div>
    <div class="card">
      <h2 style="margin-top:0">3. 次の集計（${md(a.date)}）までの予定</h2>
      <label for="p-t">これから買うチケット（円）</label><input id="p-t" type="number" inputmode="numeric" min="0" data-p="ticketYen" value="${esc(S.plan.ticketYen ?? "")}" placeholder="0">
      <div class="muted small">観劇日の翌日に加算 → <b>${md(a.ticketBy)}までに観劇</b>する分が目安</div>
      <label for="p-q">これから買うグッズ（円）</label><input id="p-q" type="number" inputmode="numeric" min="0" data-p="quatreYen" value="${esc(S.plan.quatreYen ?? "")}" placeholder="0">
      <div class="muted small">店舗は${md(a.storeBy)}まで／<b>オンラインは発送の約1か月後に加算</b>（${md(a.onlineShipBy)}頃までの発送が目安）</div>
      <label for="mp">マイページの現在のタカラット（任意・照合用）</label><input id="mp" type="number" inputmode="numeric" min="0" data-m value="${esc(S.calc.mypagePt ?? "")}" placeholder="例: 1250">
    </div>
    <div class="mini" id="mini"></div>
    <div class="warn small">ステージによる<b>チケット当選確率の変動はありません</b>（公式明記）。ステージで変わるのは、カスタマープログラム対象公演で<b>申し込める抽選回</b>や特典です。購入額の端数処理は取引ごとに異なる場合があり、実際の値とずれることがあります。</div>
  `;
  const render = () => {
    const now = calc(S.calc, RULES), fc = calc(S.calc, RULES, S.plan);
    const hasPlan = (Number(S.plan.ticketYen) || 0) + (Number(S.plan.quatreYen) || 0) > 0;
    const r = hasPlan ? fc : now;
    const max = 2500, pct = Math.min(100, (r.total / max) * 100);
    const targets = RULES.stages.filter((s) => s.min > r.total);
    const mp = Number(S.calc.mypagePt);
    $("#shareX").href = shareUrl(r, hasPlan, a);
    $("#mini").innerHTML = `<b>${num(r.total)}pt</b> <span class="badge st-${r.stage.id}">${r.stage.name}</span> ${r.next ? `<span class="small">${r.next.name}まであと${num(r.toNext)}pt</span>` : ""}`;
    $("#result").innerHTML = `
      <div class="muted">${hasPlan ? `${md(a.date)} 集計時の予測` : "現在の概算"}</div>
      <div><span class="big">${num(r.total)}</span> pt <span class="badge st-${r.stage.id}">${r.stage.name}</span></div>
      <div class="bar" aria-hidden="true"><div style="width:${pct}%;--stage:var(--${r.stage.id})"></div></div>
      <div class="ticks"><span>0</span><span>ブロンズ300</span><span>シルバー2,000</span><span>ゴールド2,500</span></div>
      ${hasPlan ? `<div class="small muted">予定なしの場合：${num(now.total)}pt（${now.stage.name}）</div>` : ""}
      <p class="small">${r.stage.benefit}</p>
      ${S.calc.tomoJoin && Number(S.calc.idPlusMonths) > 0 ? `<div class="warn small">友の会と共通ID＋は、同時には入れません（公式）。年度の途中で共通ID＋から友の会に移った方だけ、両方を入れてください。友の会を退会した方は、友の会のチェックを外してください（入会の300ptは退会で無くなります）。</div>` : ""}
    ${Number(S.calc.idPlusMonths) > 0 && Number(S.calc.squareMonths) > 0 ? `<div class="warn small">共通ID＋には、タカスク月額が含まれます。同じ月は、共通ID＋だけに入れてください。合わせて12か月までで計算しています。</div>` : ""}
      ${targets.map((t) => planHtml(planTo(r, t, RULES))).join("") || `<p><b>最上位ステージ相当です。</b></p>`}
      ${mp ? `<div class="warn small">マイページ ${num(mp)}pt との差：${mp - now.total >= 0 ? "+" : ""}${num(mp - now.total)}pt。${mp < now.total ? "加算待ち（観劇前・発送待ち等）の可能性があります。" : "入力漏れがないか確認してください。"}</div>` : ""}
      <details><summary>内訳</summary><table>${r.lines.filter((l) => l.raw > 0).map((l) => `<tr><td>${esc(l.label)}</td><td class="num">${num(l.pt)}${l.cap != null ? ` / ${num(l.cap)}` : ""}${l.capped ? " 上限" : ""}</td></tr>`).join("") || "<tr><td>まだ入力がありません</td></tr>"}</table></details>
    `;
  };
  // 金額は載せず、ステージと残りptだけをシェア（入力内容は送信しない）
  const shareUrl = (r, hasPlan, a) => {
    const url = CONFIG.siteUrl || location.origin + location.pathname;
    const head = hasPlan ? `${md(a.date)}の集計で${r.stage.name}相当の見込み` : `いま${r.stage.name}相当`;
    const next = r.next ? `。${r.next.name}まであと${num(r.toNext)}pt` : "";
    const text = `【タカラット試算】${head}${next}。次の集計日まであと${a.days}日（概算）`;
    return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}&hashtags=${encodeURIComponent(CONFIG.hashtag + ",タカラット")}`;
  };
  const planHtml = (p) => `
    <div class="card" style="margin:8px 0;background:var(--soft);border:0">
      <b>${p.target.name}まで あと ${num(p.need)}pt（${yen(p.yen)}分）</b>
      <div class="small">チケットだけなら：${p.ticketOnly != null ? yen(p.ticketOnly) : `上限のため不可（残り枠${yen(p.ticketRoomYen)}）`}<br>
      グッズだけなら：${p.quatreOnly != null ? yen(p.quatreOnly) : `上限のため不可（残り枠${yen(p.quatreRoomYen)}）`}
      ${!p.combinedPossible ? `<br><b>チケット＋グッズの上限内では届きません。</b>${S.calc.tomoJoin ? "タカスク月額（月5）" : "共通ID＋（月7。タカスク月額を含む）か、タカスク月額だけ（月5）のどちらか"}や、定期購読などが必要です。` : ""}</div>
    </div>`;
  el.addEventListener("input", (e) => {
    const t = e.target, v = t.type === "checkbox" ? t.checked : t.value, { k, p } = t.dataset, m = "m" in t.dataset;
    change((s) => {
      if (k) s.calc[k] = v;
      if (p) s.plan[p] = v;
      if (m) s.calc.mypagePt = v;
    });
    refresh();
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]"); if (!b) return;
    const k = b.dataset.add, v = Number(b.dataset.v);
    change((s) => { s.calc[k] = v === 0 ? "" : (Number(s.calc[k]) || 0) + v; });
    refresh();
  });
  // ほかの画面で変わった値も欄に出す。同じ値の欄（入力中の欄）には触らない
  refresh = () => {
    el.querySelectorAll("[data-k],[data-p],[data-m]").forEach((i) => {
      const { k, p } = i.dataset, v = k ? S.calc[k] : p ? S.plan[p] : S.calc.mypagePt;
      if (i.type === "checkbox") i.checked = !!v;
      else if (i.value !== String(v ?? "")) i.value = v ?? "";
    });
    render();
  };
  render();
}

// ---------- 観劇手帖 ----------
// 今日から先の「予定」のうち、いちばん近いもの。無ければ null。more = 同じ日のほかの予定の数
export function nextPlan(log, today) {
  const l = log.filter((x) => x.planned && /^\d{4}-\d{2}-\d{2}$/.test(x.date ?? "") && x.date >= today && !Number.isNaN(Date.parse(x.date))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return l.length ? { plan: l[0], days: Math.round((Date.parse(l[0].date) - Date.parse(today)) / 864e5), more: l.filter((x) => x.date === l[0].date).length - 1 } : null;
}
export function nextPlanHtml(log, today) {
  const n = nextPlan(log, today);
  if (!n) return "";
  const d = new Date(n.plan.date), theater = n.plan.theater === "その他" ? "" : n.plan.theater;
  return `<div class="card count"><div class="muted">次の観劇</div>
      <div>${n.days ? `あと <span class="big">${num(n.days)}</span> 日` : `<span class="big">今日</span>`} <b style="display:inline-block">（${d.getUTCFullYear()}/${d.getUTCMonth() + 1}/${d.getUTCDate()}・${"日月火水木金土"[d.getUTCDay()]}）</b></div>
      <div>${esc(n.plan.title || "（公演名なし）")}</div><div class="muted small">${esc([TROUPES[n.plan.troupe], theater, n.more ? `同じ日にほか${n.more}件` : ""].filter(Boolean).join("・"))}</div></div>`;
}
// 開いたまま日をまたいだら、入力中のフォームは触らずに日数だけ直す
document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); const b = $("#next"); if (b && !document.hidden) b.innerHTML = nextPlanHtml(S.log, todayStr()); });
// 「同じ公演をもう一度」で写すもの。日付・席・金額・メモは写さない
export const againOf = (x) => ({ title: x.title ?? "", troupe: x.troupe ?? "", theater: x.theater ?? "" });
// 費用の入力欄。空のままなら「未入力」（0円とは分ける）
const unreadable = (v) => money(v) == null && String(v ?? "").trim() !== "";
const costFields = (id, costs, x = {}) => costs.map(([k, name]) => `<label for="${id}-${k}">${name}（円・任意）</label><input type="number" inputmode="numeric" min="0" max="${COST_MAX}" id="${id}-${k}" name="${k}" value="${esc(x[k])}">${unreadable(x[k]) ? `<div class="muted small">今の記録「${esc(x[k])}」は金額として読めません。空のまま保存すれば、そのまま残ります。</div>` : ""}`).join("");
function costLine(x) {
  const c = entryCosts(x);
  if (c.total == null) return "費用：未入力";
  return `費用：${yen(c.total)}<span class="muted small">（${c.filled.map((i) => `${i.name} ${yen(i.yen)}`).join("・")}${c.blank ? `／未入力${c.blank}項目` : ""}）</span>`;
}
const entryHead = (x) => `<b>${esc(x.date)} ${x.planned ? "【予定】" : ""}${esc(x.title || "（公演名なし）")}</b><span class="muted small">${esc(TROUPES[x.troupe] || "")} ${esc(x.theater || "")} ${esc(x.seat || "")}</span><div class="small">${costLine(x)}</div>${x.memo ? `<div class="small">${esc(x.memo)}</div>` : ""}`;
// 記録一覧。data-i は、描いたときの S.log での番号（押したときは findEntry で今の場所を探す）
function logList(open = -1) {
  return S.log.map((x, i) => [x, i]).sort(([a], [b]) => (b.date || "").localeCompare(a.date || "")).map(([x, i]) => `<div class="entry">${entryHead(x)}<div class="row">${x.planned ? `<button class="chip" data-act="done" data-i="${i}">観た！記録にする</button>` : ""}<button class="chip" data-act="cost" data-i="${i}" aria-expanded="${i === open}">費用を書く</button><button class="chip" data-act="again" data-i="${i}">同じ公演をもう一度</button><button class="chip" data-act="del" data-i="${i}">削除</button></div><div data-slot="${i}"></div></div>`).join("") || `<p class="muted">まだありません</p>`;
}
function costTable(year) {
  const { done, planned } = yearCosts(S.log, year), undated = undatedCosts(S.log);
  const total = (c) => (c.filled ? yen(c.total) : "未入力");
  return `<div class="muted small" style="margin-top:10px">${year}年1月1日〜12月31日に観た分の合計（${done.count}回）</div><div class="big costTotal">${total(done)}</div>
    <table><thead><tr><th scope="col">内訳</th><th scope="col" class="num">金額</th><th scope="col" class="num">未入力</th></tr></thead><tbody>${done.items.map((c) => `<tr><td>${c.name}</td><td class="num">${c.blank === done.count ? "—" : yen(c.yen)}</td><td class="num">${c.blank}件</td></tr>`).join("")}</tbody></table>
    <p class="muted small" style="margin:8px 0 0">未入力は0円と分けて数え、合計に入れていません。${planned.count ? `<br>このほかに予定${planned.count}件：${total(planned)}${planned.filled ? `（未入力${planned.blank}項目）` : ""}` : ""}${undated ? `<br>日付の無い記録${undated}件の費用は、どの年にも入っていません。` : ""}<br>タカラットの試算（4月〜翌年3月）とは別です。ここの金額は試算に入りません。</p>`;
}
const yearOptions = (thisYear) => yearsOf(S.log, thisYear).map((y) => `<option value="${y}">${y}年</option>`).join("");
function logSummary(thisYear) {
  const yearDone = S.log.filter((x) => !x.planned && x.date?.startsWith(thisYear));
  const byT = {}; yearDone.forEach((x) => x.troupe && (byT[x.troupe] = (byT[x.troupe] || 0) + 1));
  const top = Object.entries(byT).sort((a, b) => b[1] - a[1])[0];
  return `<b>${thisYear}年の観劇：${yearDone.length}回</b>${top ? `<div class="muted small">いちばん多く観た組：${esc(top[0] === "other" ? "専科・その他" : TROUPES[top[0]] || top[0])}（${top[1]}回）</div>` : ""}`;
}
function calTable(ym, sel) {
  const g = monthGrid(ym, S.log), today = todayStr(), m = +ym.slice(5), mark = (c, n) => (n ? c + (n > 1 ? n : "") : "");
  const cell = (c) => c ? `<td><button data-day="${c.date}" class="${c.done || c.planned ? "has" : ""}${c.date === today ? " today" : ""}" aria-pressed="${c.date === sel}" aria-label="${m}月${c.day}日${c.date === today ? "、今日" : ""}${c.done ? `、記録${c.done}件` : ""}${c.planned ? `、予定${c.planned}件` : ""}">${c.day}<b>${mark("●", c.done)}${mark("○", c.planned)}</b></button></td>` : "<td></td>";
  const rows = []; for (let i = 0; i < g.length; i += 7) rows.push(`<tr>${g.slice(i, i + 7).map(cell).join("")}</tr>`);
  return `<div class="calNav"><button class="chip" data-mv="-1">前の月</button><b aria-live="polite">${+ym.slice(0, 4)}年${m}月</b><button class="chip" data-mv="1">次の月</button></div>
    <table class="cal"><thead><tr>${[..."日月火水木金土"].map((d) => `<th scope="col">${d}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table><p class="muted small calNote">●＝記録　○＝予定。日を押すと、その日の記録が出ます。</p>`;
}
function calDay(date) {
  if (!date) return "";
  return S.log.filter((x) => x.date === date).map((x) => `<div class="entry">${entryHead(x)}</div>`).join("") || `<p class="muted small">${+date.slice(5, 7)}月${+date.slice(8)}日の記録はありません。</p>`;
}
let rows = [];     // 一覧に出ている記録
let edit = null;   // 開いている費用の欄 { i: rows の番号, form }。書きかけは、別の画面へ移っても残す
let lost = "";     // 書きかけの相手の記録が無くなったときの知らせ。次に一覧のボタンを押すまで出す
function logView(el) {
  const thisYear = todayStr().slice(0, 4);
  let ym = todayStr().slice(0, 7), sel = "", costYear = thisYear;
  el.innerHTML = `
    <h1>観劇手帖</h1>
    <div id="next">${nextPlanHtml(S.log, todayStr())}</div>
    <p class="muted small">あなただけの記録です。端末内に保存され、誰にも公開されません。</p>
    <div class="card" id="logSum">${logSummary(thisYear)}</div>
    <div class="card">
      <h2 style="margin-top:0">予定・記録を追加</h2>
      <form id="f" style="scroll-margin-top:136px">
        <label class="check"><input type="checkbox" name="planned"><span>これから観る予定（当日モードが使えます）</span></label>
        <label>観劇日</label><input type="date" name="date" required value="${todayStr()}">
        <label>公演名</label><input type="text" name="title" placeholder="例：〇〇〇（自由入力）">
        <label>組</label><select name="troupe"><option value="">—</option>${Object.entries(TROUPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}<option value="other">専科・その他</option></select>
        <label>劇場</label><select name="theater"><option>宝塚大劇場</option><option>東京宝塚劇場</option><option>宝塚バウホール</option><option>その他</option></select>
        <label>座席（任意）</label><input type="text" name="seat" placeholder="例：1階 12列">
        ${costFields("f", COSTS.slice(0, 1))}
        <details class="more"><summary>ほかの費用も書く</summary>${costFields("f", COSTS.slice(1))}</details>
        <label>メモ（任意）</label><textarea name="memo" placeholder="好きだった場面、また観たいところ"></textarea>
        <div style="margin-top:12px"><button class="btn">保存</button></div>
      </form>
    </div>
    <h2>カレンダー</h2>
    <div class="card calCard"><div id="cal">${calTable(ym, sel)}</div><div id="calDay" aria-live="polite">${calDay(sel)}</div></div>
    <h2>1年の費用</h2>
    <div class="card"><label for="costYear" style="margin-top:0">年</label><select id="costYear">${yearOptions(thisYear)}</select><div id="costs">${costTable(costYear)}</div></div>
    <h2>記録一覧</h2>
    <div class="card log" id="logList">${lost}${logList()}</div>
    <a class="btn ghost" href="#backup">データのバックアップ・復元</a>
  `;
  const drawCal = () => { $("#cal", el).innerHTML = calTable(ym, sel); $("#calDay", el).innerHTML = calDay(sel); };
  const costInputs = () => [...edit.form.querySelectorAll("input")];
  const touched = (i) => i.value !== i.dataset.was || i.validity.badInput;
  const openCost = (i) => {
    const form = document.createElement("form");
    form.dataset.costs = ""; form.noValidate = true; // 直していない古い値では止めない。直した欄だけ保存のときに見る
    form.innerHTML = `${costFields("e", COSTS, rows[i])}<div style="margin-top:12px"><button class="btn">費用を保存</button></div>`;
    edit = { i, form };
    costInputs().forEach((n) => { n.dataset.was = n.value; });
  };
  // 書きかけの費用があれば、閉じる前に聞く
  const leaveCost = () => !edit || !costInputs().some(touched) || confirm("費用が書きかけです。保存しないで閉じますか？");
  // 上の入力欄と、費用の書きかけは残して、ほかを描き直す
  refresh = () => {
    const act = document.activeElement, inForm = !!edit?.form.contains(act);
    const back = act?.dataset?.day ? `[data-day="${act.dataset.day}"]` : act?.dataset?.mv ? `[data-mv="${act.dataset.mv}"]` : "";
    if (edit) {
      const i = findEntry(S.log, rows, edit.i);
      if (i < 0) {
        const left = costInputs().filter(touched).map((n) => `${COSTS.find(([k]) => k === n.name)[1]} ${esc(n.value) || "空"}`);
        if (left.length) lost = `<div class="warn small" role="status">費用を書いていた記録は、消されたか、変わりました。書きかけ：${left.join("・")}</div>`;
        edit = null;
      } else {
        edit.i = i;
        costInputs().filter((n) => !touched(n)).forEach((n) => { n.value = S.log[i][n.name] ?? ""; n.dataset.was = n.value; });
      }
    }
    rows = S.log;
    $("#next", el).innerHTML = nextPlanHtml(S.log, todayStr());
    $("#logSum", el).innerHTML = logSummary(thisYear);
    if (!yearsOf(S.log, thisYear).includes(costYear)) costYear = thisYear;
    $("#costYear", el).innerHTML = yearOptions(thisYear);
    $("#costYear", el).value = costYear;
    $("#costs", el).innerHTML = costTable(costYear);
    drawCal();
    $("#logList", el).innerHTML = lost + logList(edit ? edit.i : -1);
    if (edit) $(`[data-slot="${edit.i}"]`, el).append(edit.form);
    if (inForm && edit) act.focus({ preventScroll: true });
    else if (back) $(back, el)?.focus({ preventScroll: true });
  };
  // 一覧の i 番の記録だけを変える。今の保存の中に見つからなければ何もしない
  const changeEntry = (i, fn) => {
    const shown = rows;
    const ok = change((s) => { const at = findEntry(s.log, shown, i); if (at < 0) return false; fn(s.log, at); });
    if (!ok) alert("この記録は、ほかの画面で消されたか、変わりました。表示を新しくします。もう一度お確かめください。");
    return ok;
  };
  const focusCost = (i) => $(`[data-act="cost"][data-i="${i}"]`, el)?.focus({ preventScroll: true });
  // 保存した後、何も書いていないままの2回目（Enterの連打など）は受け付けない
  let untouched = false;
  $("#f", el).addEventListener("input", () => { untouched = false; });
  $("#f", el).addEventListener("submit", (e) => {
    e.preventDefault();
    if (untouched) return;
    const f = Object.fromEntries(new FormData(e.target));
    const x = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`, ...f, planned: !!f.planned };
    change((s) => { s.log.push({ ...x }); });
    e.target.reset(); $(".more", e.target).open = false;
    untouched = true;
    refresh(); scrollTo(0, 0);
  });
  $("#costYear", el).value = costYear;
  $("#costYear", el).addEventListener("change", (e) => { costYear = e.target.value; $("#costs", el).innerHTML = costTable(costYear); });
  // 閉じた「ほかの費用も書く」の中に直す所があるときは、開いて見せる
  el.addEventListener("invalid", (e) => { const box = e.target.closest("details"); if (box) box.open = true; }, true);
  el.addEventListener("submit", (e) => {
    if (!edit || e.target !== edit.form) return;
    e.preventDefault();
    const fixed = costInputs().filter(touched), bad = fixed.find((n) => !n.checkValidity());
    if (bad) { bad.reportValidity(); return; }
    // 直した欄だけを書く。読めない古い値や、ほかの画面で入れた費用は残る
    const v = Object.fromEntries(fixed.map((n) => [n.name, n.value]));
    let at = -1;
    if (!fixed.length) at = edit.i;
    else if (!changeEntry(edit.i, (log, j) => { Object.assign(log[j], v); at = j; })) { refresh(); return; }
    edit = null; refresh(); focusCost(at);
  });
  el.addEventListener("click", (e) => {
    const d = e.target.closest("button")?.dataset; if (!d) return;
    if (d.mv) { ym = shiftMonth(ym, +d.mv); sel = ""; drawCal(); $(`[data-mv="${d.mv}"]`, el).focus({ preventScroll: true }); }
    if (d.day) { sel = d.day; drawCal(); $(`[data-day="${sel}"]`, el).focus({ preventScroll: true }); }
    if (!d.act) return;
    lost = "";
    const i = +d.i;
    if (d.act === "cost") {
      if (!leaveCost()) return;
      const close = edit?.i === i;
      edit = null;
      if (!close) openCost(i);
      refresh();
      if (close) focusCost(i); else $("#e-price", el)?.focus();
    }
    if (d.act === "del" && confirm("この記録を削除しますか？")) {
      const mine = edit?.i === i;
      if (changeEntry(i, (log, j) => log.splice(j, 1)) && mine) edit = null;
      refresh();
    }
    if (d.act === "done") { changeEntry(i, (log, j) => { log[j].planned = false; }); refresh(); focusCost(i); }
    if (d.act === "again") {
      const f = $("#f", el), v = againOf(rows[i]);
      untouched = false;
      f.elements.title.value = v.title;
      f.elements.troupe.value = v.troupe;
      // 選択肢にない劇場名（復元した古い記録など）も、そのまま写す
      const th = f.elements.theater;
      if (v.theater && ![...th.options].some((o) => o.value === v.theater)) th.add(new Option(v.theater, v.theater));
      th.value = v.theater;
      f.scrollIntoView({ block: "start" });
      f.elements.date.focus({ preventScroll: true });
    }
  });
  if (edit && !costInputs().some(touched)) edit = null;
  if (edit) refresh(); else rows = S.log;
}

function backup(el) {
  el.innerHTML = `
    <h1>バックアップ・復元</h1>
    <div class="warn small">データはこの端末のブラウザ内だけにあります。機種変更・ブラウザのデータ削除・iPhoneのSafariで長期間開かなかった場合などに消えることがあります。定期的に書き出してください。</div>
    <div class="card"><button class="btn" id="ex">ファイルに書き出す</button><div class="row"><button class="chip" id="cp">テキストでコピー</button></div></div>
    <div class="card"><label>ファイルから復元</label><input type="file" id="im" accept="application/json,.json">
    <label>テキストから復元</label><textarea id="tx" placeholder="コピーしたテキストを貼り付け"></textarea><div style="margin-top:8px"><button class="btn ghost" id="tr">復元する</button></div></div>`;
  const data = () => (sync(), JSON.stringify({ app: "sumire-techo", v: 1, exportedAt: new Date().toISOString(), data: S }));
  $("#ex").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data()], { type: "application/json" })); a.download = `sumire-techo-${todayStr()}.json`; a.click(); };
  $("#cp").onclick = async () => { try { await navigator.clipboard.writeText(data()); alert("コピーしました"); } catch { $("#tx").value = data(); } };
  const restore = (txt) => { try { const j = JSON.parse(txt); if (j.app !== "sumire-techo") throw 0; if (!validBackup(j.data)) { alert("バックアップの形が違うため、復元できませんでした。今のデータはそのままです。"); return; } if (!confirm("現在のデータを上書きして復元しますか？")) return; if (!store.replace({ ...defaults(), ...j.data })) { alert("保存できませんでした。今のデータはそのままです。"); return; } S = store.state; saveNotice(false); applyTheme(); alert("復元しました"); location.hash = "#home"; } catch { alert("読み込めませんでした"); } };
  $("#im").onchange = async (e) => restore(await e.target.files[0].text());
  $("#tr").onclick = () => restore($("#tx").value);
}

// ---------- 初観劇ガイド ----------
const STEPS = [
  ["公演を選ぶ", "宝塚は5つの組（花・月・雪・星・宙）と専科で構成。大劇場公演は多くが「お芝居＋ショー」の二本立てで、初めてでも楽しみやすい構成です。迷ったら日程が合うものでOK。"],
  ["チケットを取る", "主な入手先は、公式のWebチケットサービス（一般前売・先着）、宝塚友の会（会員向け先行抽選）。宝塚大劇場・バウホール・東京宝塚劇場の通常公演は、プレイガイドでは売っていません。ほかの劇場は公演で違います。転売サイトでの購入は避け、公式リセールなど正規の方法を使いましょう。"],
  ["前日までに準備", "チケットの受け取り方、劇場までの行き方、開演時刻を確認。入場用のQRコードは、当日の0時から表示されます。友の会の先行で買った分は、会員証カードで入ります。オペラグラス（双眼鏡）があると表情まで見えて楽しさが倍増します。"],
  ["当日：開演30分前には到着", "開場は、宝塚大劇場とバウホールが開演の30分前、東京宝塚劇場が60分前の予定です。ロビーのショップ（キャトルレーヴ）や公演プログラムを見る時間も取ると余裕が出ます。"],
  ["上演中", "お芝居→休憩（30分程度）→ショーが基本。スマホは電源を切ってかばんへ。休憩中にお手洗いが混むので早めに。"],
  ["終演後", "感想は忘れないうちに観劇手帖へ。SNSに書くときは、まだ観ていない人へのネタバレに配慮を。"],
];
const MANNERS = [
  "上演中はスマホの電源を切る（光・振動・通知音も迷惑になります）",
  "上演中の撮影・録音・録画は禁止",
  "前のめりにならない。背もたれに背中をつけて、後ろの方の視界を守る",
  "帽子・大きな髪飾り・高く結んだ髪は後ろの視界を遮るので控えめに",
  "上演中のおしゃべり・飲食・荷物のガサガサ音を控える",
  "香水は控えめに（客席は密集しています）",
  "拍手や手拍子は周りに合わせればOK",
  "劇場ごとのルールは公式の案内を確認",
];
const GLOSSARY = [
  ["男役・娘役", "宝塚では女性のみの劇団員が、男性役（男役）と女性役（娘役）を演じます。"],
  ["トップスター", "各組の主演を務める男役。相手役の娘役は「トップ娘役」。"],
  ["組", "花・月・雪・星・宙の5組。それぞれ独自のカラーや雰囲気があります。"],
  ["専科", "特定の組に属さず、さまざまな組の公演に出演するメンバー。"],
  ["二本立て", "お芝居とショー（レビュー）の2本を一度に上演する形式。"],
  ["大階段", "ショーのフィナーレに登場する大きな階段。華やかなパレードはここから。"],
  ["銀橋（ぎんきょう）", "オーケストラピットと客席の間にある細い通路状の舞台。出演者がすぐ近くを通ります。"],
  ["羽根", "フィナーレでトップスターなどが背負う大きな羽根飾り。"],
  ["新人公演", "入団年数の浅い生徒が本公演と同じ演目を演じる特別公演。"],
  ["初日・千秋楽", "公演の初日と最終日。千秋楽は「楽（らく）」とも。"],
  ["ムラ", "宝塚大劇場（宝塚市）のある地域をファンが親しみを込めて呼ぶ言い方。"],
  ["生徒", "劇団員のこと。宝塚音楽学校の卒業生で、在団中は「生徒」と呼ばれます。"],
];
const BASE_ITEMS = ["チケット（QRコードを出すスマホ・友の会の会員証カード・紙のチケットのうち使う物）", "スマートフォン（充電済み）", "財布・交通系ICカード", "オペラグラス（あれば）", "ハンカチ・ティッシュ", "羽織るもの（客席は冷えることも）", "劇場までのアクセス確認"];

function guide(el) {
  el.innerHTML = `
    <h1>はじめての観劇ガイド</h1>
    <a class="btn" href="#day">観劇当日モード（持ち物チェック）</a>
    <h2>当日までの流れ</h2>
    <div class="card">${STEPS.map(([t, d], i) => `<h3>${i + 1}. ${t}</h3><p class="small" style="margin:0">${d}</p>`).join("")}</div>
    <h2>観劇マナー</h2>
    <div class="card"><ul class="small" style="padding-left:20px;margin:0">${MANNERS.map((m) => `<li>${m}</li>`).join("")}</ul></div>
    <h2>用語ミニ辞典</h2>
    <div class="card"><dl class="small" style="margin:0">${GLOSSARY.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl></div>
    <p class="muted small">公演・チケット・劇場の最新情報は必ず公式サイトでご確認ください。</p>`;
}

function dayView(el) {
  const items = [...BASE_ITEMS, ...S.customItems];
  const today = todayStr();
  const c = S.checklist[today] ?? {};
  const done = items.filter((x) => c[x]).length;
  const plan = S.log.find((x) => x.date === today);
  el.innerHTML = `
    <div class="dayMode">
      <h1>観劇当日モード</h1>
      ${plan ? `<p><b>${esc(plan.title || "今日の公演")}</b><br><span class="muted">${esc(plan.theater || "")} ${esc(plan.seat || "")}</span></p>` : ""}
      <div class="card"><div class="muted">出発前チェック ${done}/${items.length}</div>
      ${items.map((x) => `<label class="check ${c[x] ? "done" : ""}"><input type="checkbox" data-i="${esc(x)}" ${c[x] ? "checked" : ""}><span>${esc(x)}</span></label>`).join("")}
      <div class="row" style="margin-top:10px"><input type="text" id="ni" placeholder="持ち物を追加" style="flex:1"><button class="btn sm" id="na">追加</button></div></div>
      <div class="card"><b>開演前にもう一度</b><ul style="padding-left:22px;margin:6px 0 0"><li>スマホの電源を切る</li><li>背もたれに背中をつける</li><li>上演中は撮影・録音をしない</li></ul></div>
    </div>`;
  el.addEventListener("change", (e) => { const i = e.target.dataset.i; if (i == null) return; const v = e.target.checked; change((s) => { (s.checklist[today] ||= {})[i] = v; }); route(); });
  $("#na").onclick = () => { const v = $("#ni").value.trim(); if (v && !S.customItems.includes(v)) { change((s) => { if (!s.customItems.includes(v)) s.customItems.push(v); }); route(); } };
  // ほかの画面で変わったとき。書きかけの持ち物と、見ていた位置は残す
  refresh = () => {
    const v = $("#ni").value, on = document.activeElement === $("#ni"), y = scrollY;
    route(); $("#ni").value = v; if (on) $("#ni").focus({ preventScroll: true }); scrollTo(0, y);
  };
}

// ---------- 会員（LINE公式アカウント） ----------
function member(el) {
  const ready = !!CONFIG.lineAddUrl;
  const qr = CONFIG.lineBasicId ? `https://qr-official.line.me/sid/L/${encodeURIComponent(CONFIG.lineBasicId.replace(/^@/, ""))}.png` : "";
  el.innerHTML = `
    <h1>創立メンバー（無料）</h1>
    <div class="card">
      <p style="margin-top:0"><b>宝塚の抽選・先行販売が公式に出たら、LINEでお知らせします（無料・いつでも解除OK）</b></p>
      <p class="small" style="margin-top:0">LINEで友だち追加するだけ。先着100名の「創立メンバー」を募集しています。</p>
      <ul class="small" style="padding-left:20px">
        <li>友の会・共通ID＋の<b>抽選</b>や<b>一般前売</b>のお知らせが宝塚公式に出たら、翌朝8〜9時ごろにまとめて届く（翌朝では間に合わないものは、その日のうちに）</li>
        <li>タカラット<b>集計日の約1週間前</b>にお知らせ（年4回＋締切が近いときだけ）</li>
        <li>オンライン購入の加算タイミングなど、知らないと損する締切情報</li>
        <li>新機能を先に試せる・要望をLINEで直接届けられる</li>
      </ul>
      <p class="muted small" style="margin:0">試算や観劇手帖の内容はLINEにも運営にも送られません。配信が不要になったらブロックするだけで止まります。</p>
    </div>
    ${ready ? `
      <a class="btn" id="add" href="${esc(CONFIG.lineAddUrl)}" target="_blank" rel="noopener" style="background:#06c755;color:#fff">LINEで友だち追加</a>
      ${qr ? `<div class="card" style="text-align:center"><div class="muted small">パソコンの方はスマホで読み取り</div><img src="${qr}" alt="LINE友だち追加QRコード" width="180" height="180" loading="lazy"></div>` : ""}
    ` : `<div class="warn">LINEでの受付を準備中です。もうしばらくお待ちください。</div>`}
    <div id="card"></div>`;
  $("#add", el)?.addEventListener("click", () => { change((s) => { s.line = { ...s.line, added: true }; }); setTimeout(() => renderCard($("#card")), 300); });
  if (S.line?.added) renderCard($("#card", el));
}

function renderCard(box) {
  if (!box) return;
  const m = S.line || {};
  const url = CONFIG.siteUrl || location.origin + location.pathname;
  const text = `すみれ手帖の創立メンバーになりました。タカラットの試算と観劇手帖が使える非公式ツール（無料・ログイン不要）`;
  box.innerHTML = `
    <h2>創立メンバー証</h2>
    <p class="muted small">友だち追加ありがとうございます。シェア用の画像を作れます（この端末の中だけで作成）。</p>
    <label>カードに入れる名前（任意）</label><input type="text" id="nick" maxlength="16" value="${esc(m.nickname || "")}" placeholder="ニックネーム">
    <canvas id="cv" width="1080" height="680" aria-label="創立メンバー証" style="margin-top:12px"></canvas>
    <div class="row" style="margin-top:12px">
      <button class="btn sm" id="sh">画像を保存・シェア</button>
      <a class="btn sm ghost" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}&hashtags=${encodeURIComponent(CONFIG.hashtag)}">Xでシェア</a>
    </div>`;
  const cv = $("#cv", box), g = cv.getContext("2d");
  const draw = () => {
    const ac = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    const grd = g.createLinearGradient(0, 0, 1080, 680); grd.addColorStop(0, ac); grd.addColorStop(1, "#1f1a24");
    g.fillStyle = grd; g.fillRect(0, 0, 1080, 680);
    g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 3; g.strokeRect(36, 36, 1008, 608);
    g.fillStyle = "#fff"; g.font = "700 44px system-ui,sans-serif"; g.fillText("✦ すみれ手帖", 80, 130);
    g.font = "600 32px system-ui,sans-serif"; g.fillText("FOUNDING MEMBER", 80, 270);
    g.font = "800 110px system-ui,sans-serif"; g.fillText("創立メンバー", 80, 400);
    g.font = "600 48px system-ui,sans-serif"; g.fillText(S.line?.nickname || "", 80, 510);
    g.font = "400 30px system-ui,sans-serif"; g.fillText((TROUPES[S.troupe] ? TROUPES[S.troupe] + "カラー ・ " : "") + "非公式ファンツール", 80, 590);
  };
  draw();
  $("#nick", box).addEventListener("input", (e) => { const nickname = e.target.value; change((s) => { s.line = { ...s.line, nickname }; }); draw(); });
  $("#sh", box).onclick = () => cv.toBlob(async (b) => {
    const file = new File([b], "sumire-founding-member.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch {} }
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = file.name; a.click();
  });
}


// ---------- 起動 ----------
applyTheme();
route();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js");
