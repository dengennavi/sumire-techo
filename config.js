// 運営設定（docs/SETUP.md 参照）
export const CONFIG = {
  appName: "すみれ手帖",
  siteUrl: "https://dengennavi.github.io/sumire-techo/", // 公開URL（例: https://xxxx.github.io/sumire-techo/）
  lineAddUrl: "https://line.me/R/ti/p/@454lqgkx", // LINE公式アカウントの友だち追加URL（例: https://lin.ee/XXXXXXX）
  lineBasicId: "@454lqgkx", // ベーシックID（例: @123abcde）。QRコード表示に使う
  countUrl: "", // 任意：友だち数を返すGASのURL（gas/line-count.gs）。空なら「残り枠」非表示
  boardUrl: "https://script.google.com/macros/s/AKfycbygXy4pVLYuwDaPaS4DDza8nLew7I0DpL2zdW3Mi23mnYGDRWhZxl-AaBVM5aXB5Qshgg/exec", // 見張り当番の掲示板（gas/watch-board.gs をウェブアプリで公開したURL …/exec）。空なら「みんなの見張り」非表示
  memberGoal: 100,
  hashtag: "すみれ手帖",
};
