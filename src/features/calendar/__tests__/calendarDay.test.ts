import { getCalendarDay } from "../utils/calendarDay";

const date = "2024-02-29";
const month = { year: 2024, month: 2, monthHistory: {}, pomodoroHistory: {} };

it("閏日の実績を当日キーで集計する", () => {
  expect(
    getCalendarDay(
      {
        ...month,
        monthHistory: {
          [date]: {
            date,
            completedRoutineIds: ["a"],
            routineSnapshots: [
              { id: "a", title: "朝", category: "life", startTime: "08:00" },
            ],
          },
        },
        pomodoroHistory: { [date]: { date, completedPomodoros: 3 } },
      },
      29,
      date,
    ),
  ).toEqual({
    dateStr: date,
    isToday: true,
    isFuture: false,
    isHolidayOrWeekend: false,
    completionCount: 1,
    totalCount: 1,
    pomodoroCount: 3,
  });
});

it.each([23, 24, 25])(
  "祝日または週末の%d日は実績なしでも休日として扱う",
  (day) => {
    expect(getCalendarDay(month, day, "2024-02-22")).toMatchObject({
      isToday: false,
      isFuture: true,
      isHolidayOrWeekend: true,
      completionCount: 0,
      totalCount: 0,
      pomodoroCount: 0,
    });
  },
);
