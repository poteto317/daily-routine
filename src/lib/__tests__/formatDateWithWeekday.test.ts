import { formatDateWithWeekday } from "../formatDateWithWeekday";

describe("formatDateWithWeekday", () => {
  it.each([
    ["2026-03-15", "2026年3月15日(日)"],
    ["2026-12-31", "2026年12月31日(木)"],
    ["2028-02-29", "2028年2月29日(火)"],
  ])("%s を年月日と曜日の日本語にする", (dateKey, expected) => {
    expect(formatDateWithWeekday(dateKey)).toBe(expected);
  });
});
