import { calculateStreaks } from "../statistics/weeklyGoalStreaks";

describe("calculateStreaks", () => {
  it("空配列では現在も最長も0", () => {
    expect(calculateStreaks([], false)).toEqual({
      currentStreak: 0,
      longestStreak: 0,
    });
    expect(calculateStreaks([], true)).toEqual({
      currentStreak: 0,
      longestStreak: 0,
    });
  });

  it("全週達成では現在と最長が週数に一致する", () => {
    expect(calculateStreaks([true, true, true], false)).toEqual({
      currentStreak: 3,
      longestStreak: 3,
    });
  });

  it("途中で途切れた場合は最長と現在を分けて数える", () => {
    expect(
      calculateStreaks([true, true, false, true, true, true], false),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });
    expect(calculateStreaks([true, true, true, false, true], false)).toEqual({
      currentStreak: 1,
      longestStreak: 3,
    });
  });

  it("最終週が未達成で確定済みなら現在の連続は0になる", () => {
    expect(calculateStreaks([true, true, false], false)).toEqual({
      currentStreak: 0,
      longestStreak: 2,
    });
  });

  it("最終週が進行中なら未達成でも現在の連続を途切れさせない", () => {
    expect(calculateStreaks([true, true, false], true)).toEqual({
      currentStreak: 2,
      longestStreak: 2,
    });
  });

  it("進行中の最終週が達成済みならその週も数える", () => {
    expect(calculateStreaks([false, true, true], true)).toEqual({
      currentStreak: 2,
      longestStreak: 2,
    });
  });
});
