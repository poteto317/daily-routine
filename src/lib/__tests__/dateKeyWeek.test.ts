import { addDaysToDateKey, getMondayKey } from "../dateKeyWeek";

it("年をまたぐ日曜は前年の月曜に属し、翌日は新しい週になる", () => {
  expect(getMondayKey("2027-01-03")).toBe("2026-12-28");
  expect(getMondayKey("2027-01-04")).toBe("2027-01-04");
});
it("うるう日と夏時間の切り替えでも暦日単位で加減する", () => {
  expect(addDaysToDateKey("2024-03-01", -1)).toBe("2024-02-29");
  expect(addDaysToDateKey("2026-03-08", 1)).toBe("2026-03-09");
});
