// 花のみち半日散歩（sanpo.html）：日にち・歩き始め・使える時間から、回る順番を作る。画面にも保存にも触らない
// 事実は2027-01-01に各施設の公式ページで確認。歩く時間は official が公式の数字、ほかはこのサイトの見込み
export const CHECKED = "2027-01-01";
export const LAST_DAY = "2027-12-26"; // 祝日と休館日を確かめた範囲
export const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export const toStr = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
export const jstToday = (ms = Date.now()) => new Date(ms + 9 * 36e5).toISOString().slice(0, 10);
export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? "") && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const dow = (d) => new Date(d).getUTCDay();
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

// 内閣府の祝日（2027年）
const HOLIDAYS = new Set(["01-01", "01-11", "02-11", "02-23", "03-21", "03-22", "04-29", "05-03", "05-04", "05-05", "07-19", "08-11", "09-20", "09-23", "10-11", "11-03", "11-23"].map((x) => "2027-" + x));

// 宝塚大劇場の公演日程（公式）。x=休演日、数字=開演、k=貸切公演（時刻は公表なし）、s=新人公演
const run = (from, list) => list.split(" ").map((v, i) => [add(from, i), v]);
export const SHOWS = Object.fromEntries([
  ...run("2027-01-01", "13 11,k 11,15 x 11,15 13 13,s x 11,k k,15 x 13 11,k 13 13 11,k 11,k x 13 11,15 13 13 11,15 13"),
  ...run("2027-01-30", "13 11,k x 13 11,k 13 13 11,k 11,k x 13 11,15 11 13 11,k 11,15 x 13 11,15 11 13 11,k 11,k x 11,15 13 13,s x 11,k 11,k x 13 11,k 13 13 11,15 k,15 x 11,15 13 11,k 13 11,15 12"),
  ...run("2027-03-20", "13 11,15 x 13 11,k 13 13 11,k 11,k x 13 11,15 11 13 11,k 11,15 x 13 11,15 11 13 11,k 11,k x 11,k 13 13,s x 11,k k,15 x 13 k,15 13 13 11,k 11,k x k,15 13 11,15 13 11,15 12"),
  ...run("2027-05-08", "13 11,15 x 13 11,k 13 13 11,k 11,k x 13 11,k 11 13 11,k 11,k x 13 11,15 11 13 11,k 11,15 x 11,15 13 13,s x 11,15 11,k x 13 11,k 13 13 11,k k,15 x 11,k 13 11,15 13 11,k 12"),
]);
const TIME = { 11: "11:00", 12: "12:00", 13: "13:00", 15: "15:30", s: "18:00（新人公演）", k: "貸切公演（時刻は載っていません）" };
// 公演の入れかえの期間（前の公演の千秋楽の次の日から、次の初日の前の日まで）
const GAPS = [["2027-01-25", "2027-01-29"], ["2027-03-15", "2027-03-19"], ["2027-05-03", "2027-05-07"]];
// 終演後にサヨナラショーがあると公式に書いてある公演。終演の時刻が読めない
const FAREWELL = { "2027-01-23": "15:30", "2027-01-24": "13:00" };
export function showDay(d) {
  const v = SHOWS[d], gap = GAPS.some(([a, b]) => d >= a && d <= b), none = { codes: [], times: [], label: "", farewell: "" };
  if (!v || v === "x") return { ...none, known: !!v || gap, off: v === "x" || gap, gap };
  const codes = v.split(",");
  return { known: true, off: false, gap: false, codes, times: codes.filter((c) => /^\d/.test(c)).map((c) => TIME[c]), label: codes.map((c) => TIME[c]).join("、"), farewell: FAREWELL[d] ?? "" };
}

// 手塚治虫記念館の休館日（公式の一覧。3月4日までは長期休館）
const TEZUKA_OFF = new Set("03-08 04-12 04-19 04-26 05-10 05-17 05-24 05-31 06-07 06-14 06-21 06-28 07-05 07-12 07-13 07-14 07-15 09-06 09-13 09-27 10-04 10-12 10-13 10-14 10-15 10-18 10-25 11-01 11-08 11-15 11-29 12-06 12-13 12-20".split(" ").map((x) => "2027-" + x));

// 休みなら理由を返す。開いていれば空の文字
export const PLACES = {
  hana: { name: "花のみち", stay: 25, off: () => "", what: "宝塚駅と大劇場を結ぶ道。入口の灯籠、小林一三の像、「ベルサイユのばら」の像、燕尾服の紳士像、レビュー像を見ながら歩きます。" },
  dendo: {
    name: "宝塚歌劇の殿堂", stay: 40, u: "https://kageki.hankyu.co.jp/", link: "宝塚歌劇公式サイト",
    what: "大劇場の2階と3階。舞台の衣装や小道具の展示、大きな羽根を間近で見られるコーナーがあります。",
    fee: () => "800円（小学生から有料）", hours: "11時だけの日 9:30〜15:30／13時だけの日 10:00〜17:00／2回公演の日 9:30〜17:00。券の販売は閉館の15分前まで", closed: "大劇場の休演日",
    note: "公演の時間によって、営業時間が変わることがあります。混む日は、券の販売が早く終わったり、入場が制限されたりすることがあります。",
    off: (d) => { const s = showDay(d); return s.gap ? "公演の入れかえの期間で、大劇場の公演がありません" : s.off ? "大劇場の休演日です" : s.known ? "" : "大劇場の公演日程を、まだ確かめていない日です"; },
    // 公式の区分にない日（12時開演、新人公演の日）は、短いほうの時間で計算する
    open: (d) => { const c = showDay(d).codes; return c.includes("s") || c.join() === "12" ? ["10:00", "15:15", "15:30"] : c.length === 2 ? ["9:30", "16:45", "17:00"] : c[0] === "13" ? ["10:00", "16:45", "17:00"] : ["9:30", "15:15", "15:30"]; },
  },
  tezuka: {
    name: "手塚治虫記念館", stay: 60, u: "https://www.city.takarazuka.hyogo.jp/tezuka/", link: "手塚治虫記念館の公式",
    what: "宝塚で育った漫画家、手塚治虫の記念館。展示、アニメの上映、約2,000冊のライブラリーがあります。",
    access: "エレベーター、車いす対応のトイレ（1階）、貸し出しの車いす2台。",
    fee: (d) => (d < "2027-03-01" ? "大人700円、中高生300円、小学生100円" : "大人900円、中高生300円、小学生100円"), hours: "9:30〜17:00（入館は16:30まで）", closed: "月曜（祝日と、春休み・夏休みの間は開館）、12月29〜31日、ほか臨時の休み",
    off: (d) => (d <= "2027-03-04" ? "工事のため、2027年3月4日まで長期休館です" : TEZUKA_OFF.has(d) ? "休館日です" : ""), open: () => ["9:30", "16:30", "17:00"],
  },
  arts: {
    name: "文化芸術センターの庭園", stay: 15, u: "https://takarazuka-arts-center.jp/", link: "宝塚市立文化芸術センターの公式",
    what: "屋上庭園を散策できます。1階には、宝塚の本も並ぶライブラリーがあります。",
    access: "エレベーター、スロープ、貸し出しの車いす。",
    fee: () => "入館は基本無料（有料の展覧会もあります）", hours: "センターと屋上庭園 10:00〜18:00／メインガーデン 10:00〜17:00", closed: "月曜（祝日なら開いて、次の平日が休み）、12月29日〜1月3日、ほか臨時の休み",
    off: (d) => {
      if (d <= "2027-01-04") return "年末年始の休館です（1月5日から開館）";
      if (dow(d) === 1 && !HOLIDAYS.has(d)) return "月曜の休館日です";
      let p = add(d, -1); while (HOLIDAYS.has(p) && dow(p) !== 1) p = add(p, -1); // 祝日の月曜の、次の平日
      return !HOLIDAYS.has(d) && dow(p) === 1 && HOLIDAYS.has(p) ? "祝日の月曜に開いた代わりの休館日です" : "";
    },
    open: () => ["10:00", "17:45", "18:00"],
  },
  sumire: {
    name: "すみれ♪ミュージアム", stay: 35, u: "https://takarazuka-c.jp/bsk/sumire-museum.html", link: "宝塚文化創造館の公式",
    what: "宝塚音楽学校の旧校舎の2階。授業で使われた教材、卒業写真、約880点の歴代ポスターを見られます。衣装の前で記念撮影もできます。",
    access: "建物の出入口の前に段差か階段があり、スロープもあります。エレベーター、車いす対応のトイレ、貸し出しの車いす。",
    fee: () => "一般300円、中高生200円、小学生100円", hours: "10:00〜16:30（受付は16:00まで）", closed: "月曜（祝日は開館）、年末年始、臨時の休み",
    off: (d) => (d <= "2027-01-04" ? "年末年始の休館です（1月5日から開館）" : d === "2027-03-30" ? "臨時の休館日です" : dow(d) === 1 && !HOLIDAYS.has(d) ? "月曜の休館日です" : ""), open: () => ["10:00", "16:00", "16:30"],
  },
  bridge: { name: "宝塚大橋", stay: 10, off: () => "", what: "武庫川にかかる橋。橋の上から川と街をながめて、ひと息つきます。" },
  rest: { name: "ごはん・お茶", stay: 45, off: () => "", what: "開いている店は時刻で変わります。「観劇の日のごはん」で、間に合う店をさがしてください。" },
};

// 今日を過ぎたお知らせは出さない（until はその日まで出す。until が無い物は、公式の発表を確かめてから手で消す）
export const NOTES = [
  { until: "2027-01-04", text: "文化芸術センターと庭園、すみれ♪ミュージアムは、1月4日まで年末年始の休館です。" },
  { until: "2027-01-07", text: "文化芸術センター1階の喫茶は、1月8日から営業します。" },
  { from: "2027-01-05", until: "2027-01-24", text: "文化芸術センターの2階で、1月15〜24日に市内の子どもたちの造形作品展があります。10〜17時（入場は16時30分まで）、無料です。18日（月）は休館です。" },
  { until: "2027-02-28", text: "手塚治虫記念館の大人の入館料は、3月1日から900円に変わります。" },
  { until: "2027-03-04", text: "手塚治虫記念館は、エレベーターの工事などのため3月4日まで長期休館です。3月5日に再開の予定です。" },
  { until: "2027-03-30", text: "すみれ♪ミュージアムのある宝塚文化創造館は、3月30日が臨時休館です。" },
  { until: "2027-04-11", text: "すみれ♪ミュージアムの企画展（舞台の小道具・大道具）は、4月11日までです。そのあとの予定は公式でご確認ください。" },
  { text: "日帰り温泉のナチュールスパ宝塚は、2026年6月30日をもって休館しました。2027年度中の再開をめざすと案内されています（1月1日に確認）。" },
];
export const notesOn = (today) => NOTES.filter((n) => (!n.until || today <= n.until) && (!n.from || today >= n.from)).map((n) => n.text);
export const staleDays = (today) => Math.round((Date.parse(today) - Date.parse(CHECKED)) / 864e5);

// 歩く分数。どれも、このサイトの見込み（公式の徒歩の案内を下回らないように置いた）
const W = { "arts-bridge": 5, "arts-eki": 15, "arts-hall": 5, "arts-sumire": 10, "arts-tezuka": 5, "bridge-eki": 15, "bridge-hall": 5, "bridge-sumire": 10, "bridge-tezuka": 5, "eki-hall": 10, "eki-sumire": 15, "eki-tezuka": 10, "hall-sumire": 10, "hall-tezuka": 5, "sumire-tezuka": 10 };
const walk = (a, b) => (a === b ? 0 : W[[a, b].sort().join("-")]);
const AT = { dendo: "hall", rest: "hall" };

export const LENGTHS = [{ id: "h1", label: "1時間", min: 60 }, { id: "h2", label: "2時間", min: 120 }, { id: "half", label: "半日（3時間半）", min: 210 }];
const WANT = { h1: ["hana", "arts", "bridge", "dendo"], h2: ["hana", "sumire", "arts", "dendo", "tezuka", "bridge"], half: ["hana", "sumire", "rest", "dendo", "tezuka", "arts", "bridge"] };
const ORDER = { before: ["hana", "tezuka", "arts", "sumire", "bridge", "rest", "dendo"], after: ["dendo", "sumire", "tezuka", "arts", "bridge", "rest", "hana"] };
// 終演の目安＝開演＋公式の「約3時間」＋客席を出る10分（こちらの目安）
export const STARTS = [{ id: "am", label: "朝10時から", at: "10:00", dir: "before" }, { id: "a11", label: "11時公演のあと", at: "14:10", dir: "after", show: "11:00" }, { id: "a13", label: "13時公演のあと", at: "16:10", dir: "after", show: "13:00" }];
// その日に公式に載っている公演の「あと」だけを出す。日程が分からない日は両方残す
// 1回目が貸切公演の日は時刻の公表が無いので、11時と置いて目安として出す（guess）。サヨナラショーのある公演のあとは出さない
export function startsOn(d) {
  const s = showDay(d), first = s.codes[0] === "k";
  return STARTS.filter((x) => !x.show || (!s.off && s.farewell !== x.show && (!s.known || s.times.includes(x.show) || (first && x.id === "a11")))).map((x) => (first && x.id === "a11" ? { ...x, guess: true } : x));
}
// 今日を選んだとき、歩き始めの時刻がもう過ぎているか（now は日本時間の、0時からの分）
export const isPast = (d, startId, today, now) => d === today && now > toMin(STARTS.find((x) => x.id === startId).at);
export const jstMin = (ms = Date.now()) => Math.floor((ms + 9 * 36e5) / 6e4) % 1440;

function simulate(ids, d, st) {
  const before = st.dir === "before", stops = []; let t = toMin(st.at), at = before ? "eki" : "hall";
  for (const id of ORDER[st.dir].filter((x) => ids.includes(x))) {
    const p = PLACES[id], from = id === "hana" ? (before ? "eki" : "hall") : AT[id] ?? id, w = walk(at, from), arrive = t + w;
    if (p.open) {
      const [o, last, close] = p.open(d).map(toMin);
      if (arrive < o) return { bad: id, why: `着くころには、まだ開いていません（${toStr(o)}から）` };
      if (arrive > last || arrive + p.stay > close) return { bad: id, why: "着くころには、入れる時間を過ぎているか、見る時間が足りません" };
    }
    stops.push({ id, walk: w, from: arrive, to: arrive + p.stay }); t = arrive + p.stay; at = id === "hana" ? (before ? "hall" : "eki") : from;
  }
  const w = walk(at, before ? "hall" : "eki");
  return { stops, back: w, end: t + w };
}
export function course(d, startId, lengthId) {
  if (!isDay(d)) throw new RangeError("日にちが分かりません");
  const st = STARTS.find((x) => x.id === startId), len = LENGTHS.find((x) => x.id === lengthId);
  if (!st || !len) throw new RangeError("選んだものが分かりません");
  const want = WANT[len.id], out = []; let ids = [];
  for (const id of want) {
    const why = PLACES[id].off(d); if (why) { out.push({ id, why }); continue; }
    const r = simulate([...ids, id], d, st);
    if (r.bad) out.push({ id, why: r.bad === id ? r.why : "ほかの場所と合わせると、時間が足りません" });
    else if (r.end - toMin(st.at) > len.min - 10) out.push({ id, why: "選んだ時間には入りきりません", time: true });
    else ids.push(id);
  }
  const r = simulate(ids, d, st), s = showDay(d);
  // 朝の散歩のあと、開演30分前までに劇場へ戻れる公演があるか
  const next = st.dir === "before" ? { late: s.times.filter((x) => r.end > toMin(x) - 30), ok: s.times.filter((x) => r.end <= toMin(x) - 30) } : { late: [], ok: [] };
  return { start: toMin(st.at), startAt: st.dir === "before" ? "宝塚駅" : "宝塚大劇場", endAt: st.dir === "before" ? "宝塚大劇場" : "宝塚駅", ...r, out, next };
}
