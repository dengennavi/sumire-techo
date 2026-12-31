// 車いす・託児の期限の目安（画面なし）。日付は "YYYY-MM-DD"、すべて日本の日付
const DAY = 864e5;
export const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const dow = (d) => new Date(d + "T00:00:00Z").getUTCDay(); // 0=日
export const jstToday = (ms = Date.now()) => new Date(ms + 9 * 36e5).toISOString().slice(0, 10);
export const mdw = (d) => `${+d.slice(5, 7)}月${+d.slice(8, 10)}日（${"日月火水木金土"[dow(d)]}）`;

// 内閣府「国民の祝日」CSV の2027年分。ほかの年は持っていないので日付を出さない
const HOLIDAYS = { 2027: ["01-01", "01-11", "02-11", "02-23", "03-21", "03-22", "04-29", "05-03", "05-04", "05-05", "07-19", "08-11", "09-20", "09-23", "10-11", "11-03", "11-23"] };

// 公式で確かめた休みは「毎週月曜」と「12月31日」。祝日と12/29〜1/3は、休みかもしれない日として
// 早い側に倒すために除く（休みだと公式が言っているわけではない）
export function mayBeClosed(d) {
  const md = d.slice(5);
  return dow(d) === 1 || md >= "12-29" || md <= "01-03" || !!HOLIDAYS[d.slice(0, 4)]?.includes(md);
}

// 車いすの申込の目安：公式は「前日まで（定休日除く）」
export function wheelchairBy(date) {
  let d = addDays(date, -1);
  while (mayBeClosed(d)) d = addDays(d, -1);
  return HOLIDAYS[date.slice(0, 4)] ? d : null;
}

// 託児：公式は「30日前から」「5日前まで」。5日前が休みかもしれない日なら、その前の日を目安にする
export function childRoom(date) {
  const open = addDays(date, -30), last = addDays(date, -5);
  let by = last;
  while (mayBeClosed(by)) by = addDays(by, -1);
  return HOLIDAYS[date.slice(0, 4)] ? { open, last, by } : null;
}

// いまどの段階か
export const wheelchairState = (by, today) => (today > by ? "late" : today === by ? "today" : "ok");
export const childState = (c, today) => (today < c.open ? "before" : today > c.last ? "closed" : today >= c.by ? "today" : "open");
