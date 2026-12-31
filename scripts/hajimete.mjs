// 「はじめての宝塚」の計算（画面は hajimete.html）
// 開場（開演の何分前か）と上演時間（分・休憩こみ）：公式のよくある質問（2027-01-01確認）
export const VENUE = { "宝塚大劇場": { open: 30, length: 180 }, "東京宝塚劇場": { open: 60, length: 180 }, "宝塚バウホール": { open: 30, length: 150 } };
export function dayPlan(venue, start) {
  const v = VENUE[venue], m = /^(\d{1,2}):(\d{2})$/.exec(start || "");
  if (!v || !m || +m[1] > 23 || +m[2] > 59) return null;
  const at = +m[1] * 60 + +m[2], f = (n) => { n = (n + 1440) % 1440; return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; };
  return { open: f(at - v.open), seat: f(at - 5), start: f(at), end: f(at + v.length) };
}
// 税込。公式の公演ページ（2027-01-01確認）。公演で変わることがある
export const SEATS = {
  "宝塚大劇場": [["SS席", 14000], ["S+席", 10500], ["S席", 8000], ["A席", 5500], ["B席", 3500]],
  "東京宝塚劇場": [["SS席", 14000], ["S席", 11000], ["A席", 5500], ["B席", 3500]],
};
const yen = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
export const cost = ({ seat, travel, food, goods, opera } = {}) => yen(seat) + yen(travel) + yen(food) + yen(goods) + (opera ? 500 : 0);
