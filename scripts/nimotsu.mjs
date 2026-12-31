// 劇場内コインロッカー（公式の「よくあるご質問」、2027-01-01に照合）。単位は cm。どの寸法も公式で「約」
export const LOCKERS = {
  宝塚大劇場: { keep: 300, desk: "改札の中のインフォメーション（開場後）", sizes: [{ name: "小", h: 29, w: 34, d: 42, yen: 100 }, { name: "中", h: 50, w: 34, d: 42, yen: 200 }, { name: "大", h: 77, w: 34, d: 48, yen: 300 }] },
  東京宝塚劇場: { keep: 200, desk: "1階のご案内カウンター", sizes: [{ name: "小", h: 28, w: 34, d: 42, yen: 100 }, { name: "大", h: 52, w: 34, d: 42, yen: 200 }] },
};
export const TIGHT = 2; // 公式の寸法が「約」なので、余りがこれ未満なら「ぎりぎり」
// 90度ずつ向きを変えた6通りで、入るいちばん小さいロッカーを探す（斜め入れは考えない）。
// 数字が足りなければ undefined、どれにも入らなければ null。upright は、立てたまま入るか
export function fitLocker(theater, h, w, d) {
  const L = LOCKERS[theater];
  if (!L || ![h, w, d].every((x) => Number.isFinite(x) && x > 0)) return undefined;
  const ways = [[h, w, d], [h, d, w], [w, h, d], [w, d, h], [d, h, w], [d, w, h]];
  for (const s of L.sizes) {
    const fits = ways.map((b, i) => ({ up: i < 2, room: Math.min(s.h - b[0], s.w - b[1], s.d - b[2]) })).filter((x) => x.room >= 0);
    if (!fits.length) continue;
    const best = Math.max(...fits.map((x) => x.room));
    return { ...s, upright: fits.some((x) => x.up), tight: best < TIGHT };
  }
  return null;
}
