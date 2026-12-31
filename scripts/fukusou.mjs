// 服装チェックの判定。src: official=公式の案内にあること / fan=ファンの声（決まりではない） / guess=このサイトの提案
// kind: change=替える・預ける / care=気をつける / ok=そのまま
const n = (label, kind, src, text) => ({ label, kind, src, text });
export const ITEMS = {
  usual: n("ふだんのお出かけの服", "ok", "official", "そのままで行けます。ドレスコード（服装の決まり）は特にありません。"),
  suit: n("スーツ・仕事着", "ok", "guess", "そのままで行けます。社員証や鳴る小物は、外しておくと落ち着きます。"),
  denim: n("デニム", "ok", "fan", "「問題ない」という声と「避けたほうがよい」という声があります。気になる日は、上をきれいめに。"),
  tee: n("Tシャツ", "ok", "fan", "「問題ない」という声と「周りがきれいめで気になった」という声があります。羽織りを1枚足すと落ち着きます。"),
  mini: n("短いスカート", "ok", "fan", "ひざに掛ける大判のハンカチやショールがあると安心、という声があります。"),
  sandal: n("サンダル", "ok", "fan", "素足は冷房で寒いという声があります。靴下が1足あると安心です。"),
  lightshoe: n("光る靴・音が鳴る靴", "change", "official", "別の靴に替えましょう。公式が、観劇では遠慮するよう求めています。"),
  bag: n("大きな荷物", "change", "official", "ロッカーに預けましょう。通路をふさがないためのお願いです。"),
  rustle: n("カサカサ鳴る上着", "care", "fan", "開演前に脱いでおきましょう。動くと音が出て気になる、という声があります。"),
  volume: n("広がる服", "care", "fan", "座ったとき、隣の席にはみ出さないようにまとめましょう。"),
  hat: n("帽子", "care", "fan", "席に着いたら脱ぎましょう。後ろの方の視界に入るという声があります。"),
  highhair: n("高い位置の髪", "care", "fan", "低い位置でまとめ直しましょう。頭の上のお団子や盛った髪は、後ろの視界に入るという声があります。"),
  ornament: n("大きな髪飾り", "care", "fan", "外すか、小さいものに替えましょう。光る飾りも気になるという声があります。"),
  kimono: n("着物", "care", "fan", "帯は平らに結び、背もたれに背中がつくか確かめましょう。"),
  scent: n("香水", "care", "fan", "控えめにしましょう。強い香りがつらいという声があります。"),
};
export function judge(picked = []) {
  const items = Object.keys(ITEMS).filter((k) => picked.includes(k)).map((k) => ITEMS[k]);
  const by = (kind) => items.filter((x) => x.kind === kind);
  const change = by("change"), care = by("care"), ok = by("ok");
  const title = !items.length ? "上から選ぶと、ここに答えが出ます"
    : change.length ? `替えたい・預けたいものが${change.length}つあります`
    : care.length ? `気をつけたいことが${care.length}つあります`
    : "その服で行けます";
  return { title, change, care, ok };
}
