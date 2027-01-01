// 観劇手帖の費用・月の表の計算と、保存のしかた（画面なし）
export const COSTS = [["price", "チケット代"], ["fare", "交通費"], ["stay", "宿泊費"], ["goods", "グッズ代"], ["other", "その他"]];
export const COST_MAX = 99999999;

// 未入力（null）と0円は別に扱う。項目の無い古い記録も未入力
export function money(v) {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

// 1件の費用。total は1つも入力がなければ null
export function entryCosts(x) {
  const filled = COSTS.map(([k, name]) => ({ name, yen: money(x[k]) })).filter((c) => c.yen != null);
  return { filled, blank: COSTS.length - filled.length, total: filled.length ? filled.reduce((a, c) => a + c.yen, 0) : null };
}

// 1年の合計。観た分（done）と予定（planned）は混ぜない
export function yearCosts(log, year) {
  const sum = (list) => {
    const items = COSTS.map(([k, name]) => {
      const v = list.map((x) => money(x[k])), ok = v.filter((n) => n != null);
      return { name, yen: ok.reduce((a, b) => a + b, 0), blank: v.length - ok.length };
    });
    return { count: list.length, items, total: items.reduce((a, c) => a + c.yen, 0), filled: list.some((x) => entryCosts(x).total != null), blank: items.reduce((a, c) => a + c.blank, 0) };
  };
  const list = log.filter((x) => String(x.date ?? "").startsWith(year + "-"));
  return { done: sum(list.filter((x) => !x.planned)), planned: sum(list.filter((x) => x.planned)) };
}
// 選べる年（新しい順）。今年はいつも入れる
export const yearsOf = (log, thisYear) => [...new Set([thisYear, ...log.map((x) => /^\d{4}(?=-)/.exec(x.date ?? "")?.[0]).filter(Boolean)])].sort().reverse();

// 費用はあるのに日付が無く、どの年にも入らない記録の数
export const undatedCosts = (log) => log.filter((x) => !/^\d{4}-/.test(x.date ?? "") && entryCosts(x).total != null).length;

// 月は "YYYY-MM"
export const shiftMonth = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
// 日曜はじまりの月の表。前後の空きは null
export function monthGrid(ym, log) {
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  const cells = Array(new Date(Date.UTC(y, m - 1, 1)).getUTCDay()).fill(null);
  for (let day = 1, last = new Date(Date.UTC(y, m, 0)).getUTCDate(); day <= last; day++) {
    const date = `${ym}-${String(day).padStart(2, "0")}`, items = log.filter((x) => x.date === date);
    const planned = items.filter((x) => x.planned).length;
    cells.push({ day, date, done: items.length - planned, planned });
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

// 一覧に出ていた記録（shown の i 番）が、今の log の何番かを返す。はっきりしなければ -1
// id が無い記録・同じ id の記録があるので、番号や id だけでは決めない
export function findEntry(log, shown, i) {
  const x = shown[i]; if (!x) return -1;
  const at = (list, ok) => list.flatMap((e, n) => (ok(e) ? [n] : []));
  const text = JSON.stringify(x), same = (e) => JSON.stringify(e) === text;
  const was = at(shown, same), now = at(log, same);
  // 中身が全部同じ記録：数が減っていたら、どれが消されたか分からないので選ばない
  if (now.length >= was.length) return now[was.indexOf(i)];
  // 中身が変わった記録：前も今も、その id が1件だけのときに限る
  const byId = (e) => e?.id === x.id;
  if (now.length || x.id == null || x.id === "" || at(shown, byId).length !== 1) return -1;
  const hit = at(log, byId);
  return hit.length === 1 ? hit[0] : -1;
}

const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const SHAPE = { log: Array.isArray, customItems: Array.isArray, calc: isObj, plan: isObj, checklist: isObj, troupe: (v) => typeof v === "string", line: (v) => v === null || isObj(v) };
// バックアップの中身が手帖の形か。書き出したファイルには、記録が0件でも log が必ず入っている
export const validBackup = (d) => isObj(d) && Array.isArray(d.log) && Object.entries(SHAPE).every(([k, ok]) => !(k in d) || ok(d[k]))
  && d.log.every((x) => isObj(x) && (x.date == null || typeof x.date === "string"));

// 端末の中の保存。変えるたびに読み直し、変えた所だけを重ねて書く
// 書けなかった変更は取っておき、次に書けたときに一緒に入れる
export function createStore({ key, storage, defaults }) {
  let seen, pending = [], state, had = false; // had = 一度でも中身を読めた・書けた
  // 形の違う項目だけ、はじめの値にする
  const parse = (v) => {
    const s = { ...defaults(), ...(isObj(v) ? v : {}) };
    for (const [k, ok] of Object.entries(SHAPE)) if (k in s && !ok(s[k])) s[k] = defaults()[k];
    s.log = s.log.filter(isObj);
    return s;
  };
  // 読めないとき、前はあった中身が空や別の形になったときは null（今の画面の内容を使う）
  const read = () => {
    try {
      const raw = storage().getItem(key), v = raw ? JSON.parse(raw) : null, whole = isObj(v) && Array.isArray(v.log);
      if (had && !whole) return null;
      const s = parse(v);
      had = whole; seen = raw; pending.forEach((fn) => fn(s));
      return s;
    } catch { return null; }
  };
  const write = (s) => { try { const raw = JSON.stringify(s); storage().setItem(key, raw); seen = raw; had = true; return true; } catch { return false; } };
  state = read() ?? defaults();
  return {
    get state() { return state; },
    get failed() { return pending.length > 0; },
    // fn は渡された中身を直接変える。false を返したら書かない
    change(fn) {
      const s = read() ?? structuredClone(state), ok = fn(s) !== false;
      state = s;
      if (ok) pending = write(s) ? [] : [...pending, fn];
      return ok;
    },
    // ほかの画面で変わっていたら読み直して true
    sync() {
      let raw; try { raw = storage().getItem(key); } catch { return false; }
      if (raw === seen) return false;
      const s = read(); if (!s) return false;
      state = s; return true;
    },
    // 復元：丸ごと置き換える。書けなければ何も変えない
    replace(s) { if (!write(s)) return false; pending = []; state = s; return true; },
  };
}
