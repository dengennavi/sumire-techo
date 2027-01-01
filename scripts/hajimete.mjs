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

// 「どの公演にする？」：場所と月で公演をしぼる。日程は next-chance.mjs の openShows から受け取る（ここには日付を書かない）
export const areaOf = (venue) => { const v = String(venue ?? "").normalize("NFKC"); return /^(宝塚|梅田芸術劇場)/.test(v) ? "west" : /^(東京|日本青年館|Kanadevia)/i.test(v) ? "east" : "other"; };
// 題名は『』の中の主題だけにする（読みがなのカッコと、－…－の副題を省く）
const mainTitle = (s) => s.replace(/[（(][^）)]*[）)]/g, "").replace(/\s*－.*$|\s+[-–—].*$/, "").trim();
export const titlesOf = (show) => { const l = [...String(show ?? "").matchAll(/『([^』]*)』/g)].map((m) => mainTitle(m[1])).filter(Boolean); return l.length ? l : [String(show ?? "")]; };
// ひとこと予習：公式の作品紹介で確認（2027-01-01）。組と題名の両方がぴったり同じときだけ出す
export const YOSHU = [
  ["月組", "天穹のアルテミス", "1970年代の初め、アメリカの宇宙飛行士の話"],
  ["花組", "エリザベート", "日本では1996年に宝塚が初めて上演した作品"],
  ["雪組", "Monte-Cristo", "原作はデュマの小説「モンテ・クリスト伯」"],
  ["雪組", "Snowing!!", "お芝居ではなく、ショーの公演"],
  ["宙組", "The London Way", "1970年代の初めのロンドン、記者の話"],
  ["星組", "大奥", "原作はよしながふみさんの漫画「大奥」"],
  ["星組", "I am Heathcliff", "原作はエミリー・ブロンテの小説「嵐が丘」"],
  ["雪組", "陽炎のごとく", "幕末の長州藩の話"],
  ["花組", "にぎたつの海に月出づ", "飛鳥時代の話。万葉集の歌が題材"],
  ["花組", "Ave Mare!", "コンサートの公演"],
  ["星組", "あぶない刑事", "1986年に始まったテレビドラマが原作"],
  ["月組", "カナリア", "パリが舞台のコメディ。人間界に来た悪魔の話"],
  ["花組", "わたしの幸せな結婚", "原作は顎木あくみさんの小説「わたしの幸せな結婚」"],
  ["月組", "泣くな道真", "原作は澤田瞳子さんの小説。大宰府に左遷された菅原道真の話"],
];
const same = (s) => s.normalize("NFKC").replace(/\s/g, "");
export function yoshu(troupe, show) {
  for (const t of titlesOf(show)) { const y = YOSHU.find(([k, n]) => k === troupe && same(n) === same(t)); if (y) return { title: t, text: y[2] }; }
  return null;
}
// 選べる月：今月から、日程がある最後の月まで（"2027-01" の形）
export function monthsOf(shows, today) {
  const last = shows.map((s) => s.run.end.slice(0, 7)).sort().at(-1), out = [];
  for (let [y, m] = today.split("-").map(Number); last; m === 12 ? (y++, m = 1) : m++) { const k = `${y}-${String(m).padStart(2, "0")}`; if (k > last) break; out.push(k); }
  return out;
}
// その月に1日でもかかる、まだ終わっていない公演。始まる日の順
export const pickShows = (shows, { area, month }, today) => shows
  .filter((s) => areaOf(s.venue) === area && s.run.end >= today && s.run.start.slice(0, 7) <= month && s.run.end.slice(0, 7) >= month)
  .sort((a, b) => a.run.start.localeCompare(b.run.start) || a.run.end.localeCompare(b.run.end));
