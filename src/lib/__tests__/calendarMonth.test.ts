import { buildDateString, getDaysInMonth } from "../calendarMonth";

describe("getDaysInMonth", () => {
  it("各月の日数を返す", () => {
    expect(getDaysInMonth(2026, 1)).toBe(31);
    expect(getDaysInMonth(2026, 4)).toBe(30);
    expect(getDaysInMonth(2026, 12)).toBe(31);
  });

  it("うるう年の 2 月は 29 日、平年は 28 日", () => {
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2025, 2)).toBe(28);
    expect(getDaysInMonth(2028, 2)).toBe(29);
    expect(getDaysInMonth(2026, 2)).toBe(28);
  });

  it("100 の倍数の年は平年、400 の倍数の年はうるう年", () => {
    expect(getDaysInMonth(2100, 2)).toBe(28);
    expect(getDaysInMonth(2000, 2)).toBe(29);
  });
});

describe("buildDateString", () => {
  it("月日を 2 桁に埋める", () => {
    expect(buildDateString(2026, 1, 5)).toBe("2026-01-05");
  });

  it("2 桁の月日はそのまま", () => {
    expect(buildDateString(2026, 12, 31)).toBe("2026-12-31");
  });
});
