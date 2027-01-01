// 観劇の日のごはん：開演時刻から、入れる店と時刻を出す計算。店の情報は data/gohan.json
export const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export const toStr = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
export const RUN = 180;    // 公式の案内「休憩を含めて約3時間」
export const ARRIVE = 60;  // 食べ終える目安：開演の何分前か（こちらの目安）
export const LEAVE = 10;   // 客席を出るまで（こちらの目安）
export const SPARE = 15;   // 店に着いてから注文の締め切りまで、最低ほしい時間（こちらの目安）

// 宝塚大劇場の中の店は、公演の組み方で時間が変わる。type は公式の区分に合わせる
export const DAYS = {
  takarazuka: [
    { id: "one13", type: "one13", start: "13:00", label: "13時（1回だけの日）" },
    { id: "one11", type: "one11", start: "11:00", label: "11時（1回だけの日）" },
    { id: "two11", type: "two", start: "11:00", label: "11時（2回公演の日）" },
    { id: "two15", type: "two", start: "15:30", label: "15時30分（2回公演の日）" },
  ],
  tokyo: ["11:00", "13:30", "15:30", "18:00"].map((s) => ({ id: "t" + s.replace(":", ""), type: "all", start: s, label: s.replace(":00", "時").replace(":30", "時30分") })),
};
export const findDay = (th, id) => DAYS[th]?.find((d) => d.id === id) ?? null;
const windowsOf = (x, type) => (x.w.all ?? x.w[type] ?? []).map(([a, b]) => [toMin(a), toMin(b)]);
export const guessOf = (x, type) => x.guess?.all ?? x.guess?.[type] ?? "";
// 並べ方：劇場から近い順。同じなら名前の順
const byNear = (a, b) => a.shop.walk - b.shop.walk || a.shop.name.localeCompare(b.shop.name, "ja");

export function plan(shops, th, dayId, tag = "") {
  const d = findDay(th, dayId);
  if (!d) throw new RangeError("公演の時刻が分かりません");
  const s = toMin(d.start), by = s - ARRIVE, end = s + RUN, before = [], after = [];
  for (const shop of shops.filter((x) => x.th === th && (!tag || x.tags.includes(tag)))) {
    const ws = windowsOf(shop, d.type), guess = guessOf(shop, d.type);
    const latest = Math.floor((by - shop.walk - shop.stay) / 5) * 5;
    const b = ws.filter(([o]) => o <= latest).at(-1);
    if (b) before.push({ shop, from: toStr(b[0]), to: toStr(Math.min(latest, b[1])), guess: b[1] < latest ? guess : "" });
    const arrive = Math.ceil((end + LEAVE + shop.walk) / 5) * 5;
    const a = ws.find(([o, lo]) => lo >= Math.max(arrive, o) + SPARE);
    if (a) after.push({ shop, from: toStr(Math.max(arrive, a[0])), to: toStr(a[1]), guess });
  }
  return { start: d.start, by: toStr(by), end: toStr(end), before: before.sort(byNear), after: tag === "asa" ? [] : after.sort(byNear) };
}
// 手土産：開演30分前までに買えるか、終演後に着いて10分は開いているか
export function giftPlan(gifts, th, dayId) {
  const d = findDay(th, dayId), s = toMin(d.start), end = s + RUN;
  return gifts.filter((g) => g.th === th).map((shop) => {
    const w = windowsOf(shop, d.type)[0];
    if (!w) return { shop, known: false, before: false, after: false, close: "" };
    return { shop, known: true, before: w[0] + 10 + shop.walk <= s - 30, after: end + LEAVE + shop.walk + 10 <= w[1], close: toStr(w[1]), guess: guessOf(shop, d.type) };
  });
}
export const jstDay = (ms) => new Date(ms + 9 * 36e5).toISOString().slice(0, 10);
// 日付つきのお知らせは、until を過ぎたら出さない。from があれば、その日から出す
const live = (n, today) => n.until >= today && (!n.from || n.from <= today);
export const activeNotes = (shop, today) => shop.notes.filter((n) => live(n, today)).map((n) => n.text);
// 大きな字の時刻に添える断り（貸切で早く閉まる日がある間だけ）
export const exceptOf = (shop, today) => shop.notes.find((n) => n.except && live(n, today))?.except ?? "";
export const daysSince = (day, today) => Math.round((Date.parse(today) - Date.parse(day)) / 864e5);
