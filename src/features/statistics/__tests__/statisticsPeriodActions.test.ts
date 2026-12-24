import {
  createStatisticsNextPeriodAction,
  createStatisticsPreviousPeriodAction,
  createStatisticsTodayAction,
} from "../page/statisticsPeriodActions";

describe("statisticsPeriodActions", () => {
  it("週表示の前後移動 action を作る", () => {
    const setCurrentDate = jest.fn();
    const currentDate = new Date("2026-03-08T00:00:00.000Z");

    const previous = createStatisticsPreviousPeriodAction({
      viewMode: "week",
      currentDate,
      year: 2026,
      month: 3,
      setCurrentDate,
    })();
    expect(previous.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(setCurrentDate).toHaveBeenCalledWith(previous);

    const next = createStatisticsNextPeriodAction({
      viewMode: "week",
      currentDate,
      year: 2026,
      month: 3,
      setCurrentDate,
    })();
    expect(next.toISOString()).toBe("2026-03-15T00:00:00.000Z");
  });

  it("月/カテゴリ表示の前後移動 action を作る", () => {
    const setCurrentDate = jest.fn();
    const currentDate = new Date("2026-03-08T00:00:00.000Z");

    const previous = createStatisticsPreviousPeriodAction({
      viewMode: "month",
      currentDate,
      year: 2026,
      month: 3,
      setCurrentDate,
    })();
    expect(previous.getFullYear()).toBe(2026);
    expect(previous.getMonth()).toBe(1);
    expect(previous.getDate()).toBe(1);

    const next = createStatisticsNextPeriodAction({
      viewMode: "category",
      currentDate,
      year: 2026,
      month: 3,
      setCurrentDate,
    })();
    expect(next.getFullYear()).toBe(2026);
    expect(next.getMonth()).toBe(3);
    expect(next.getDate()).toBe(1);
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
