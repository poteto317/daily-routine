import { checkPeriodNavigation } from "./periodNavigationCases";
import {
  createStatisticsNextPeriodAction,
  createStatisticsPreviousPeriodAction,
  createStatisticsTodayAction,
} from "../page/statisticsPeriodActions";

describe("statisticsPeriodActions", () => {
  checkPeriodNavigation({
    createStatisticsNextPeriodAction,
    createStatisticsPreviousPeriodAction,
  });

  it("today action を作る", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-03-08T12:00:00.000Z"));

    const setCurrentDate = jest.fn();
    const today = createStatisticsTodayAction(setCurrentDate)();
    expect(today.toISOString()).toBe("2026-03-08T12:00:00.000Z");
    expect(setCurrentDate).toHaveBeenCalledWith(today);

    jest.useRealTimers();
  });
});

it("前後の年をまたいでも基準日は変更せず、指定年月から月初を返す", () => {
  const currentDate = new Date(2026, 6, 31, 16, 15);
  const setCurrentDate = jest.fn();
  const params = {
    viewMode: "category" as const,
    currentDate,
    year: 2026,
    setCurrentDate,
  };
  const prev = createStatisticsPreviousPeriodAction({ ...params, month: 1 })();
  const next = createStatisticsNextPeriodAction({ ...params, month: 12 })();
  expect(prev).toEqual(new Date(2025, 11, 1));
  expect(next).toEqual(new Date(2027, 0, 1));
  expect(setCurrentDate.mock.calls).toEqual([[prev], [next]]);
  expect(currentDate).toEqual(new Date(2026, 6, 31, 16, 15));
});
