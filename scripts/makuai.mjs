// 幕間の時間割。割り振りはこちらの目安。最後の5分は席にいる時間として残す（公式の案内は「開演5分前にはご着席」）
export const MODES = [["seat", "持ってきて食べる"], ["reserve", "予約した店で"], ["lounge", "ラウンジ・売店で"]];
export function breakPlan(minutes, mode = "seat") {
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 60) throw new RangeError("休憩は15〜60分で入れてください");
  const back = minutes - 5, cut = (r) => Math.round(back * r);
  const rows = {
    seat: [["お手洗いへ", cut(.55)], ["軽く食べる", cut(.9)], ["片づけて、携帯の電源を切る", back]],
    reserve: [["予約した店へ移動", cut(.15)], ["食べる", cut(.65)], ["お手洗いに寄って席へ", back]],
    lounge: [["ラウンジか売店に並ぶ", cut(.35)], ["飲む・食べる", cut(.6)], ["お手洗いに寄って席へ", back]],
  }[mode];
  if (!rows) throw new RangeError("食べ方が分かりません");
  let from = 0; const out = [];
  for (const [label, to] of rows) { out.push({ from, to, label }); from = to; }
  out.push({ from: back, to: minutes, label: mode === "seat" ? "席で待つ" : "席で待つ。携帯の電源を切る" });
  return out;
}
export const tooShort = (minutes, mode) => (mode === "reserve" ? minutes < 25 : minutes < 20);
// 休憩に入った時刻が、まだ今の休憩のものか（前の日の記録を使わない）
export const running = (start, minutes, now) => Number.isFinite(start) && start > 0 && now >= start && now - start < minutes * 6e4;
