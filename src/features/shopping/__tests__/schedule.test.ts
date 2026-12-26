import { afterPurchase, defer, isSuggested, type Schedule } from "../schedule";

const cycle: Schedule = {
  days: 14,
  due: "2026-12-31",
  automatic: true,
  deferred: false,
};

describe("買い時の提案", () => {
  it.each([
    [1, "2026-12-30", false],
    [1, "2026-12-31", true],
    [7, "2026-12-29", false],
    [7, "2026-12-30", true],
    [14, "2026-12-28", false],
    [14, "2026-12-29", true],
    [30, "2026-12-27", false],
    [30, "2026-12-28", true],
    [30, "2027-01-03", true],
  ] as const)("%i日間隔の%sの提案は%s", (days, today, want) => {
    expect(isSuggested({ ...cycle, days }, today)).toBe(want);
  });

  it("見送り後は延長した期限まで提案を抑える", () => {
    const next = defer(cycle, "2026-12-29");
    expect(next).toEqual({
      ...cycle,
      days: 17,
      due: "2027-01-03",
      deferred: true,
    });
    expect(isSuggested(next, "2027-01-02")).toBe(false);
    expect(isSuggested(next, "2027-01-03")).toBe(true);
  });
  it("遅れて見送った場合は今日から延ばし、固定中は間隔を保つ", () => {
    expect(defer({ ...cycle, automatic: false }, "2027-01-05")).toEqual({
      ...cycle,
      automatic: false,
      due: "2027-01-08",
      deferred: true,
    });
  });
  it("毎日なら翌日まで待ち、長い間隔は上限を超えない", () => {
    expect(defer({ ...cycle, days: 1 }, "2026-12-31").due).toBe("2027-01-01");
    expect(defer({ ...cycle, days: 3650 }, "2026-12-31").days).toBe(3650);
  });
});

describe("購入実績による調整", () => {
  it.each([
    ["2026-12-11", 12, "2026-12-23"],
    ["2026-12-19", 16, "2027-01-04"],
    ["2026-12-14", 13, "2026-12-27"],
    ["2026-12-16", 15, "2026-12-31"],
    ["2026-12-02", 10, "2026-12-12"],
    ["2027-02-01", 18, "2027-02-19"],
    ["2026-12-01", 14, "2026-12-15"],
  ] as const)("%sに買った時の次回を実績から求める", (date, days, due) => {
    expect(
      afterPurchase({ ...cycle, deferred: true }, date, "2026-12-01"),
    ).toEqual({ ...cycle, days, due });
  });
  it("初回と手動固定では間隔を変えず、うるう日を含める", () => {
    expect(afterPurchase(cycle, "2028-02-15")).toEqual({
      ...cycle,
      due: "2028-02-29",
    });
    expect(
      afterPurchase({ ...cycle, automatic: false }, "2028-02-21", "2028-02-13"),
    ).toEqual({ ...cycle, automatic: false, due: "2028-03-06" });
  });
  it("極端に遅い次回も上限内に収める", () => {
    expect(
      afterPurchase({ ...cycle, days: 3650 }, "2026-12-01", "2001-01-10").days,
    ).toBe(3650);
  });
});
