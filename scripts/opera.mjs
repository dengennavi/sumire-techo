// オペラグラスの選び方（opera.html）の判定。画面には触らない
export const CHECKED = "2027-01-01";

// 倍率・重さ・明るさ・実視界・アイレリーフは、メーカー公式の仕様（CHECKED に照合）
// price は同じ日の価格比較サイトの最安値を丸めた目安
export const MODELS = [
  { name: "ケンコー SG-HII 8×21", mag: 8, g: 198, bright: 6.8, fov: 7.2, eye: 10, price: "約3千円", stab: false },
  { name: "ケンコー Classi-air 8×21DH", mag: 8, g: 170, bright: 6.8, fov: 7, eye: 11.1, price: "約6千円", stab: false },
  { name: "ケンコー ウルトラビューEXコンパクト 8×32", mag: 8, g: 375, bright: 16, fov: 8.3, eye: 15.2, price: "約2万5千円", stab: false },
  { name: "ケンコー ウルトラビューEXコンパクト 10×32", mag: 10, g: 370, bright: 10.2, fov: 6.7, eye: 15, price: "約2万4千円", stab: false },
  { name: "キヤノン 8×20 IS", mag: 8, g: 420, bright: 6.3, fov: 6.6, eye: 13.5, price: "約6万円", stab: true },
  { name: "ニコン STABILIZED 10x25 S", mag: 10, g: 405, bright: 6.3, fov: 5.4, eye: 14, price: "約7万5千円", stab: true },
];

const SEATS = {
  "1f-front": { mag: 8, why: "舞台が近いので、なくても楽しめる席です。使うなら、見える範囲が広い8倍が合います。" },
  "1f-back": { mag: 8, why: "表情を見るのにも、動きを追うのにも使いやすい倍率です。" },
  "2f": { mag: 10, why: "舞台が遠くなるので、8倍より顔が大きく見える10倍が合います。" },
  any: { mag: 8, why: "10倍より手のふるえが目立ちにくく、見える範囲も広めなので、最初の1台に向きます。" },
};

// 席ごとに答えは1つ。手のふるえや酔いが心配な人は、どの席でも8倍
export function choose({ seat, shaky = false, glasses = false }) {
  const s = SEATS[seat];
  if (!s) throw new Error("席が選ばれていません");
  const mag = shaky ? 8 : s.mag;
  const why = mag === s.mag ? s.why : "2階では10倍が目安ですが、倍率が高いほど揺れが目立ちます。揺れが心配なら8倍が合います。";
  const picks = MODELS.filter((m) => m.mag === mag && (!glasses || m.eye >= 15));
  return { mag, why, picks };
}

export function isOld(checked, now, days = 90) {
  return (now - Date.parse(checked + "T00:00:00+09:00")) / 864e5 > days;
}
