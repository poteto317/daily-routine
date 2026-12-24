import { checkPeriodNavigation } from "./periodNavigationCases";
import {
  createStatisticsNextPeriodAction,
  createStatisticsPageStateResult,
  createStatisticsPreviousPeriodAction,
  createStatisticsTodayAction,
} from "../page/statisticsPageStateActions";

describe("statisticsPageStateActions", () => {
  checkPeriodNavigation({
    createStatisticsNextPeriodAction,
    createStatisticsPreviousPeriodAction,
  });

  it("today action と result 組み立てを行う", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-03-08T12:00:00.000Z"));

    const setCurrentDate = jest.fn();
    const today = createStatisticsTodayAction(setCurrentDate)();
    expect(today.toISOString()).toBe("2026-03-08T12:00:00.000Z");
    expect(setCurrentDate).toHaveBeenCalledWith(today);

    const params = {
      viewMode: "week" as const,
      setViewMode: jest.fn(),
      year: 2026,
      month: 3,
      weeklyStats: { totalCompleted: 1 },
      monthlyStats: { totalCompleted: 2 },
      categoryStats: [{ category: "work", totalCompleted: 3 }],
      weeklyGoalProgress: [],
      goToPreviousPeriod: jest.fn(() => today),
      goToNextPeriod: jest.fn(() => today),
      goToToday: jest.fn(() => today),
    };
    expect(createStatisticsPageStateResult(params)).toEqual(params);

    jest.useRealTimers();
  });
});
