import { getFirstDayOfMonth, toMonthDate } from "../utils/calendarDate";

describe("calendarDate", () => {
  describe("toMonthDate", () => {
    it("月（1 始まり）の 1 日を返す", () => {
      const date = toMonthDate(2026, 1);
      expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
        2026, 0, 1,
      ]);
    });

    it("12 月を返す", () => {
      const date = toMonthDate(2026, 12);
      expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
        2026, 11, 1,
      ]);
    });
  });

  describe("getFirstDayOfMonth", () => {
    it("1 日の曜日を返す（日曜 0）", () => {
      expect(getFirstDayOfMonth(2026, 3)).toBe(0); // 2026-03-01 は日曜
      expect(getFirstDayOfMonth(2026, 1)).toBe(4); // 2026-01-01 は木曜
      expect(getFirstDayOfMonth(2026, 8)).toBe(6); // 2026-08-01 は土曜
    });
  });
});
