// 遠征の宿と費用（画面は ensei.html）。日付は "YYYY-MM-DD"（日本の暦）
import { dayPlan } from "./hajimete.mjs";
const DAY = 864e5;
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "") && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
export const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const jstToday = (ms = Date.now()) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);

// 宿の事実は、各宿と宝塚歌劇の公式サイトの原文にある物だけ（2027-01-01に照合）。料金は載せない。並びは劇場に近い順の目安で、おすすめ順ではない
// for=目的、facts=[見出し, 中身]、until 付きの notes はその日を過ぎると出さない
export const PURPOSES = {
  宝塚大劇場: { near: "劇場まで歩ける", women: "女性専用", bath: "温泉", late: "夜遅く着く", bag: "荷物を預ける", other: "宝塚が満室" },
  東京宝塚劇場: { near: "劇場まで歩ける", women: "女性専用の階", bath: "お風呂の施設", late: "夜遅く着く", bag: "荷物を預ける", other: "電車で少し移動" },
};
export const HOTELS = {
  宝塚大劇場: [
    { n: "宝塚ホテル", u: "https://www.hankyu-hotel.com/hotel/hh/takarazukahotel", for: ["near", "bag"], at: "劇場の隣。徒歩約1分", io: "14:00〜11:00", facts: [["荷物", "宿泊者専用のセルフロッカー"], ["部屋", "1人用は17.1㎡と18.2㎡"]], notes: [] },
    { n: "ホテル グレースイン宝塚", u: "https://www.grace-inn-takarazuka.com/", for: ["near", "women", "late", "bag"], at: "劇場から徒歩3分", io: "15:00〜10:30", facts: [["女性専用", "女性だけの宿"], ["夜", "機械で受付。24時間、オペレーターが対応。門限なし"], ["荷物", "朝から館内のロッカーに自分で"]], notes: [] },
    { n: "ホテル カレント宝塚", u: "https://www.current-takarazuka.com/", for: ["near", "women", "bag"], at: "劇場から徒歩5〜7分ほど", io: "13:00か14:00〜12:00", facts: [["女性専用", "女性だけの宿"], ["夜", "フロントは9〜21時。ほかの時間は自分で手続き（部屋番号と鍵の案内は先にメールで届く）。着く時刻は先に連絡"], ["荷物", "着いた日は9時から預かり。帰る日はロッカーを23時まで"], ["お風呂", "部屋はシャワー。浴槽は共用"]], notes: [{ t: "2階の部屋へは階段です。取り消し料は1週間前からかかります。" }] },
    { n: "宝塚ワシントンホテル", u: "https://washington-hotels.jp/takarazuka/", for: ["near", "bath", "late", "bag"], at: "劇場まで徒歩7分。阪急宝塚駅から徒歩1分", io: "14:00〜11:00", facts: [["お風呂", "宝塚温泉「銀の湯」"], ["夜", "フロントは24時間。22時を過ぎるときは先に連絡"], ["荷物", "着く日の朝から、帰る日のうちまで預かり"]], notes: [{ t: "宿が決めた催しの期間は、取り消し料が60日前から50%、7日前から100%です。" }] },
    { n: "宝塚温泉 ホテル若水", u: "https://www.h-wakamizu.com/", for: ["near", "bath"], at: "劇場まで徒歩約10分（川の向こう岸）", io: "予約の画面で", facts: [["お風呂", "展望大浴場と露天風呂"], ["車いす", "貸し出しあり。客室や浴場で使うときは先に連絡"]], notes: [{ t: "月に2日ほど、不定期の休館日があります。" }] },
    { n: "ホテルヴィスキオ尼崎", u: "https://jrwest-hotels.jp/vischio-amagasaki/", for: ["other", "bag"], at: "JR尼崎駅に直結。JR宝塚駅まで快速で約19分", io: "15:00〜11:00", facts: [["荷物", "着く前・出た後も、その日のうちは無料で預かり"]], notes: [{ t: "2027年1月11日に泊まると、夜中の0時〜5時は停電の予定です。水道・お手洗い・空調・エレベーターも使えません。", until: "2027-01-11" }] },
    { n: "ホテル阪急レスパイア大阪", u: "https://www.hankyu-hotel.com/hotel/respire/osaka", for: ["other"], at: "阪急の大阪梅田駅から徒歩約5分。宝塚駅まで急行で約35分", io: "15:00〜12:00", facts: [], notes: [] },
    { n: "レム新大阪", u: "https://www.hankyu-hotel.com/hotel/remm/shinosaka", for: ["other", "bag"], at: "新大阪駅に直結。宝塚へは大阪駅で乗り換え", io: "14:00〜12:00", facts: [["荷物", "宿泊者用のワイヤーロッカー（無料）。使えるのは着く日か帰る日"]], notes: [] },
  ],
  東京宝塚劇場: [
    { n: "レム日比谷", u: "https://www.hankyu-hotel.com/hotel/remm/hibiya", for: ["near", "bag"], at: "劇場まで徒歩すぐ。日比谷駅A5出口から徒歩1分", io: "14:00〜12:00", facts: [["荷物", "宿泊者用のロッカー（無料）。着く日か帰る日の8〜24時"], ["お風呂", "セミダブルとスモールツインはシャワーだけ"]], notes: [{ t: "2027年2月20日の夜は、点検で宿が休みです。", until: "2027-02-20" }] },
    { n: "ザ・ゲートホテル東京", u: "https://www.gate-hotel.jp/tokyo/", for: ["near", "bag"], at: "日比谷駅A1出口から徒歩1分、有楽町駅から徒歩3分", io: "14:00〜11:00", facts: [["荷物", "フロントで預かり"], ["夜", "22時30分から朝6時は玄関に鍵。遅く着くときは先に連絡。チェックインのあとは部屋の鍵で入れる"]], notes: [{ t: "2027年1月7日の夜は、点検で宿が休みです。", until: "2027-01-07" }, { t: "取り消し料は前日80%、当日100%です（プランで違うことがあります）。" }] },
    { n: "第一ホテル東京", u: "https://www.hankyu-hotel.com/hotel/dh/dhtokyo", for: ["other"], at: "新橋駅から地下の歩道で直結、徒歩約2分", io: "15:00〜12:00", facts: [], notes: [{ t: "2027年1月11日の夜は、点検で宿が休みです。", until: "2027-01-11" }] },
    { n: "相鉄フレッサイン 新橋日比谷口", u: "https://www.sotetsu-hotels.com/fresa-inn/shimbashi/", for: ["other", "late", "bag"], at: "新橋駅の日比谷口から徒歩2分", io: "15:00〜11:00", facts: [["夜", "フロントは24時間。24時を過ぎるときは先に連絡"], ["荷物", "着く日と帰る日だけ、フロントで預かり"]], notes: [{ t: "別館に泊まるときも、受付は本館です。支払いはカードかQRコード決済だけで、現金は使えません。" }, { t: "別館は2027年1月5日から3月20日まで工事で、音や揺れが出ることがあります。", until: "2027-03-20" }] },
    { n: "ダイワロイネットホテル新橋", u: "https://www.daiwaroynet.jp/shinbashi/", for: ["other", "women", "late"], at: "JR新橋駅の日比谷口から徒歩約3分", io: "14:00〜11:00", facts: [["女性専用", "女性専用の階あり。入るときに認証が必要"], ["夜", "24時から朝6時は玄関に鍵。インターホンで受付"], ["部屋", "女性専用の階の部屋は13㎡"]], notes: [{ t: "2027年1月24日は停電の点検で、チェックインは17時からです。", until: "2027-01-24" }] },
    { n: "レム東京京橋", u: "https://www.hankyu-hotel.com/hotel/remm/tokyo-kyobashi", for: ["other"], at: "東京駅の八重洲南口から徒歩約7分", io: "14:00〜12:00", facts: [], notes: [{ t: "2027年1月17日の夜は、点検で宿が休みです。", until: "2027-01-17" }] },
    { n: "アワーズイン阪急", u: "https://www.hankyu-hotel.com/hotel/hh/oursinnh", for: ["other", "bath"], at: "大井町駅から徒歩1分。東京駅まで京浜東北線で15分", io: "15:00〜11:00", facts: [["お風呂", "「おふろの王様」（有料）"]], notes: [
      { t: "おふろの王様は、工事で2027年1月12日（朝風呂のあと）から2月28日まで休み。3月1日から4月8日の朝までは泊まる人だけ、一部だけ使えます。", until: "2027-04-08" },
      { t: "2027年5月5日の夜は、点検で宿が休みです。", until: "2027-05-06" },
      { t: "ツイン館は2028年8月まで（予定）外壁の工事で、昼に音が出ることがあります。工事は2027年4月から。", until: "2028-08-31" },
    ] },
  ],
};
export const pick = (theater, purpose) => (HOTELS[theater] ?? []).filter((h) => h.for.includes(purpose));
export const notesOn = (h, today) => h.notes.filter((x) => !x.until || today <= x.until).map((x) => x.t);

// 泊まる日の n 日前まで無料 → その日
export const freeUntil = (stay, n) => (isDay(stay) && Number.isInteger(n) && n >= 0 && n <= 365 ? addDays(stay, -n) : null);
const icsEsc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
const bytes = (s) => new TextEncoder().encode(s).length;
function foldLine(line) {
  const out = []; let cur = "";
  for (const ch of line) { if (bytes(cur) + bytes(ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ""; } cur += ch; }
  return [...out, cur].join("\r\n ");
}
// 期限の日を終日の予定にし、前の日の朝9時に知らせる
export function cancelIcs(memos, nowMs = Date.now()) {
  const c = (d) => d.replace(/-/g, ""), stamp = new Date(nowMs).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sumire-techo//ensei//JA", "CALSCALE:GREGORIAN"];
  for (const m of memos) if (isDay(m.limit)) L.push("BEGIN:VEVENT", `UID:${icsEsc(m.id)}@sumire-ensei`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${c(m.limit)}`, `DTEND;VALUE=DATE:${c(addDays(m.limit, 1))}`, "TRANSP:TRANSPARENT", `SUMMARY:${icsEsc(`宿の無料取消は今日まで：${m.name}`)}`, `DESCRIPTION:${icsEsc(`泊まる日 ${m.stay}。締切の時刻は予約の画面でご確認ください。`)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(`明日まで：${m.name} の無料取消`)}`, "TRIGGER:-PT15H", "END:VALARM", "END:VEVENT");
  return [...L, "END:VCALENDAR"].map(foldLine).join("\r\n") + "\r\n";
}

// 開演＋上演時間＋駅まで。日付をまたいだら next=true
export function clockAdd(hm, min) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hm ?? "") || !(min >= 0)) return null;
  const [h, m] = hm.split(":").map(Number), t = h * 60 + m + Math.round(min), p = (n) => String(n).padStart(2, "0");
  return { time: `${p(Math.floor(t / 60) % 24)}:${p(t % 60)}`, next: t >= 1440 };
}

// 東京都の宿泊税（1人1泊の宿泊料金から）。2027-04-01 に泊まる分から新しい決まり。100円未満を切り捨ててから3%（東京都の宿泊税Q&A 28）
export function tokyoTax(yen, stay) {
  if (stay >= "2027-04-01") return yen < 13000 ? 0 : Math.floor(yen / 100) * 3;
  return yen < 10000 ? 0 : yen < 15000 ? 100 : 200;
}
const n0 = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
// すべて1人分。連泊で4月1日をまたぐときは、1泊ずつ数える
export function tripCost(o) {
  const hotel = n0(o.hotel), nights = Math.min(30, Math.floor(n0(o.nights)));
  const parts = { 交通: n0(o.fare), 宿: hotel * nights, チケット: n0(o.ticket) * Math.floor(n0(o.shows)), "食事・グッズなど": n0(o.other) };
  if (o.tokyo && isDay(o.stay)) { let tax = 0; for (let i = 0; i < nights; i++) tax += tokyoTax(hotel, addDays(o.stay, i)); if (tax) parts["東京都の宿泊税（目安）"] = tax; }
  return { parts, total: Object.values(parts).reduce((a, b) => a + b, 0) };
}
// 残りの予算で、同じ費用の遠征にあと何回行けるか。予算が空のときと、1回の費用が0円のときは null。short=1回分に足りない額
export function tripsLeft(budget, cost) {
  if (budget === "" || budget == null || !(+budget >= 0) || !(n0(cost) > 0)) return null;
  const trips = Math.floor(+budget / +cost);
  return { trips, left: +budget - trips * +cost, short: trips ? 0 : +cost - +budget };
}

// 内閣府「国民の祝日」CSV（2027-01-01確認）で確かめた年だけ。無い年は判定しない（null）
export const HOLIDAYS = { 2027: ["01-01", "01-11", "02-11", "02-23", "03-21", "03-22", "04-29", "05-03", "05-04", "05-05", "07-19", "08-11", "09-20", "09-23", "10-11", "11-03", "11-23"] };
export const isHoliday = (d) => HOLIDAYS[d.slice(0, 4)]?.includes(d.slice(5)) ?? null;
// 宿が高くなりそうな夜（泊まる日）。このサイトの推測で、料金や空室ではない。run={start,end}
// hot=千秋楽の前夜か、理由が2つ以上。unknown=祝日を判定できない夜がある年
export function busyNights(run, today) {
  const nights = [], unknown = new Set();
  for (let d = addDays(run.start, -1); d < run.end; d = addDays(d, 1)) {
    if (d < today) continue;
    const next = addDays(d, 1), sat = new Date(d + "T00:00:00Z").getUTCDay() === 6, hol = isHoliday(next), last = next === run.end, why = [];
    if (hol === null) unknown.add(next.slice(0, 4));
    if (last) why.push("千秋楽の前夜");
    if (next === run.start) why.push("初日の前夜");
    if (d === run.start) why.push("初日の夜");
    if (sat) why.push("土曜"); else if (hol) why.push("祝日の前夜");
    if (why.length) nights.push({ date: d, why, hot: last || why.length > 1 });
  }
  return { nights, unknown: [...unknown] };
}

// 1泊2日の例。開場と上演時間は公式の案内（hajimete.mjs）、ほかはこのサイトの提案。[時刻か時間帯, すること]
export function modelTrip(theater, start) {
  const p = HOTELS[theater] && start >= "09:00" && start <= "20:00" ? dayPlan(theater, start) : null;
  if (!p) return null;
  const east = theater === "東京宝塚劇場", night = start >= "17:00", early = start < "12:00";
  return {
    day1: [
      ["観る前", "宿に荷物を預ける（できるかは宿に確認）。" + (early ? "お昼は、終演のあとに。" : night ? "早めの夕食をすませる。" : "早めのお昼をすませる。")],
      [p.open, "開場の予定"], [p.start, "開演"], [p.end + "ごろ", "終演の目安"],
      ["終演のあと", night ? "そのまま宿へ。買い物は2日目に。" : early ? (east ? "有楽町か銀座で、遅めのお昼。" : "遅めのお昼のあと、花のみちを通って宿のほうへ。") : east ? "有楽町か銀座で夕食。店は先に決めておく。" : "花のみちを通って宿のほうへ。夕食の店は先に決めておく。"],
    ],
    day2: east ? [["朝", "日比谷公園か皇居外苑を散歩"], ["昼", "銀座で買い物と食事"], ["午後", "宿で荷物を受け取って、駅へ"]]
      : [["朝", "武庫川のそばを散歩"], ["午前", "劇場の中の「宝塚歌劇の殿堂」（800円）。9時30分か10時から、17時まで（11時公演だけの日は15時30分まで）。入館券は閉まる15分前まで。劇場の休演日は休み。月曜はほとんど休演日なので、日曜に観るなら1日目" + (start >= "14:00" ? "の、観る前に" : "に")], ["昼", "食事とおみやげ。荷物を受け取って、駅へ"]],
  };
}
