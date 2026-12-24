import { uiTextConfig } from "../index";
import { MONDAY_FIRST_WEEKDAYS, WEEKDAY_LABELS } from "../weekdays";

it("日曜始まりの曜日番号を維持し、祝日は選択肢の末尾だけに置く", () => {
  expect(uiTextConfig.days.map(({ value, label }) => [value, label])).toEqual([
    [0, "日"],
    [1, "月"],
    [2, "火"],
    [3, "水"],
    [4, "木"],
    [5, "金"],
    [6, "土"],
    [7, "祝"],
  ]);
  expect(WEEKDAY_LABELS).toEqual(["日", "月", "火", "水", "木", "金", "土"]);
  expect(MONDAY_FIRST_WEEKDAYS.map(({ value }) => value)).toEqual([
    1, 2, 3, 4, 5, 6, 0,
  ]);
});
