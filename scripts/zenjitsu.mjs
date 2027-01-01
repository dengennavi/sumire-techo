// 観劇前日の準備メモ（画面なし）。日付は "YYYY-MM-DD"、時刻つきは日本時間
export const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const jstToday = (ms = Date.now()) => new Date(ms + 9 * 36e5).toISOString().slice(0, 10);
export const mdw = (d) => `${+d.slice(5, 7)}月${+d.slice(8, 10)}日（${"日月火水木金土"[new Date(d + "T00:00:00Z").getUTCDay()]}）`;

export const BUY = {
  web: "公式Webの一般前売・共通ID＋の先行",
  tomo: "友の会の先行販売",
  resaleT: "公式リセール（友の会の会員）",
  resale: "公式リセール（会員ではない）",
  paper: "紙のチケットが手元にある",
  other: "団体・貸切・電話など（ほかの劇場はプレイガイドも）",
};
const MAIN = ["宝塚大劇場", "東京宝塚劇場", "宝塚バウホール"];

// 入場に要る物。公式FAQ 85・87・88・89・90・104・108・1107（2027-01-01確認）
// 3つの劇場のほかは、受け取り方が公演と買い方で変わるので決めつけない
export function need(buy, theater) {
  const card = { what: "友の会の会員証カード（本人の物）", todo: "友の会の会員証カード（本人の物）", tonight: "今夜、かばんに入れておきましょう。" };
  if (buy === "paper") return { what: "紙のチケット", todo: "紙のチケット（日付と開演時刻も見る）", tonight: "今夜、日付と開演時刻を見て、かばんに入れておきましょう。" };
  if (buy === "other") return { what: "買った先から案内された物", todo: "チケット（買った先の案内を、今夜読み直す）", tonight: "買った先からの案内を、今夜読み直しておきましょう。" };
  if (!MAIN.includes(theater)) return { what: "買ったときに選んだ受取方法の物", todo: "チケット（買ったときのメールで、受取方法を今夜確かめる）", tonight: "この劇場では、公演と買い方で受取方法が変わります。買ったときのメールを、今夜確かめておきましょう。" };
  if (buy === "tomo") return { ...card, tonight: "QRコードは出ません。" + card.tonight };
  if (buy === "resaleT") return card;
  return { what: "QRコードを出すスマホ", todo: "スマホ（QRコードは当日の0時から出る。今夜は、買ったときのメールを探しておく）",
    tonight: "QRコードは観る日の0時から出ます。今夜は、買ったときのメールか「マイページ」を開けるか確かめておきましょう。" + (buy === "web" ? "友の会の会員は、会員証カードでも入れます。" : "") };
}

export function memo({ buy, date, time, theater, seat, extra }) {
  const main = MAIN.includes(theater), n = need(buy, theater);
  const head = [`【観劇メモ】${mdw(date)}${time ? ` ${time}開演` : ""}`, main && theater, seat && `席：${seat}`].filter(Boolean);
  const todo = [n.todo, "スマホの充電", main ? "オペラグラス（劇場で借りるなら現金5,500円。うち5,000円は返すと戻る）" : "オペラグラス", "行き方と、劇場に着きたい時刻", extra].filter(Boolean).map((x) => `□ ${x}`);
  const info = main ? [`開場は開演の${theater === "東京宝塚劇場" ? 60 : 30}分前の予定`, `上演時間は休憩を含めて${theater === "宝塚バウホール" ? "約2時間30分" : "約3時間"}（公演で変わる）`] : [];
  return [...head, "", ...todo, "", ...info, "開演時刻は公式サイトでもう一度確認"].join("\n");
}

// カレンダー用ファイル
const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line) { // 1行75バイトまで
  const enc = new TextEncoder(), out = []; let cur = "", n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; } cur += ch; n += b; }
  return [...out, cur].join("\r\n ");
}
export function ics({ uid, at, title, note, now }) {
  const t = Date.parse(at);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sumire-techo//zenjitsu//JA", "BEGIN:VEVENT", `UID:${uid}@sumire-techo`, `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(t)}`, `DTEND:${utc(t + 18e5)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(note)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
