import { renderHook } from "@testing-library/react";
import { getTodayString } from "@/lib/storage/core";
import { jstTodayKeyToMonthDate } from "../utils/date";

jest.mock("../budgetPageStateHelpers", () => ({
  getMonthStateSnapshot: jest.fn(() => ({ monthBudget: 32000 })),
}));

jest.mock("../budgetViewStateActions", () => ({
  createInitialBudgetViewState: jest.fn(() => ({
    currentDate: new Date("2026-03-07T00:00:00.000Z"),
  })),
}));

import { getMonthStateSnapshot } from "../budgetPageStateHelpers";
import { createInitialBudgetViewState } from "../budgetViewStateActions";
import { useBudgetPageInitialState } from "../useBudgetPageInitialState";

describe("useBudgetPageInitialState", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("初期日付から snapshot と initial state を一度だけ組み立てる", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T12:00:00+09:00"));
    const expectedDate = jstTodayKeyToMonthDate(getTodayString());

    const { result, rerender } = renderHook(() => useBudgetPageInitialState());

    expect(getMonthStateSnapshot).toHaveBeenCalledTimes(1);
    expect(getMonthStateSnapshot).toHaveBeenCalledWith(
      expectedDate,
      "2026-03-07",
    );
    expect(createInitialBudgetViewState).toHaveBeenCalledTimes(1);
    expect(createInitialBudgetViewState).toHaveBeenCalledWith(expectedDate, {
      monthBudget: 32000,
    });

    rerender();

    expect(getMonthStateSnapshot).toHaveBeenCalledTimes(1);
    expect(createInitialBudgetViewState).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual(
      (createInitialBudgetViewState as jest.Mock).mock.results[0].value,
    );
  });

  it("UTC で JST が翌月になる瞬間は、初期月が JST 月の月初になる", () => {
    // UTC 2026-03-31 15:30 = JST 2026-04-01 00:30
    jest.useFakeTimers().setSystemTime(new Date("2026-03-31T15:30:00.000Z"));
    const todayKey = getTodayString();
    expect(todayKey).toBe("2026-04-01");
    const expectedDate = jstTodayKeyToMonthDate(todayKey);

    renderHook(() => useBudgetPageInitialState());

    expect(getMonthStateSnapshot).toHaveBeenCalledWith(
      expectedDate,
      "2026-04-01",
    );
    expect(expectedDate.getFullYear()).toBe(2026);
    expect(expectedDate.getMonth()).toBe(3);
    expect(expectedDate.getDate()).toBe(1);
  });
});
