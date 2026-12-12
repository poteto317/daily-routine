import type { Expense } from "@/types/routine";
import { calculateBudgetMetrics } from "../utils/metrics";

describe("calculateBudgetMetrics", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T12:00:00+09:00"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("当月の各種メトリクスを正しく組み立てる", () => {
    const expenses: Expense[] = [
      { id: "e1", date: "2026-03-01", amount: 1000, createdAt: "" },
      { id: "e2", date: "2026-03-05", amount: 500, createdAt: "" },
      { id: "e3", date: "2026-03-07", amount: 800, createdAt: "" },
    ];
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const monthBudget = 31000;

    const metrics = calculateBudgetMetrics(currentDate, monthBudget, expenses, "2026-03-07");

    // 支出合計: 1000 + 500 + 800 = 2300
    // 今日の支出: 800
    // 残り予算: 31000 - 2300 = 28700
    // 1日あたり予算: 31000 / 31 = 1000
    // 未入力日数: 今日(03-07)以外の入力日は 03-01, 03-05 の2日 -> 31 - 2 = 29
    // 1日あたり使える金額: 28700 / 29
    expect(metrics).toEqual({
      dailyBudget: 1000,
      dailyRemainingBudget: 28700 / 29,
      isCurrentMonth: true,
      remaining: 28700,
      todayExpense: 800,
      totalExpense: 2300,
      unenteredDays: 29,
    });
  });

  it("当月外（翌月）の場合は unenteredDays と dailyRemainingBudget を 0 にする", () => {
    const expenses: Expense[] = [
      { id: "e1", date: "2026-04-01", amount: 1200, createdAt: "" },
    ];
    const futureDate = new Date("2026-04-01T00:00:00+09:00");
    const monthBudget = 30000;

    const metrics = calculateBudgetMetrics(futureDate, monthBudget, expenses, "2026-03-07");

    expect(metrics).toEqual({
      dailyBudget: 1000,
      dailyRemainingBudget: 0,
      isCurrentMonth: false,
      remaining: 28800,
      todayExpense: 0,
      totalExpense: 1200,
      unenteredDays: 0,
    });
  });

  it("monthBudget が 0 の場合は dailyBudget と dailyRemainingBudget を 0 にする", () => {
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const metrics = calculateBudgetMetrics(currentDate, 0, [], "2026-03-07");

    expect(metrics.dailyBudget).toBe(0);
    expect(metrics.dailyRemainingBudget).toBe(0);
    expect(metrics.remaining).toBe(0);
  });

  it("todayKey を渡したとき時計を読まずメトリクスを算出する", () => {
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const metrics = calculateBudgetMetrics(
      currentDate,
      31000,
      [
        {
          id: "e1",
          date: "2026-03-07",
          amount: 1000,
          createdAt: "2026-03-07T00:00:00.000Z",
        },
      ],
      "2026-03-07"
    );

    expect(metrics.isCurrentMonth).toBe(true);
    expect(metrics.todayExpense).toBe(1000);
  });

  it("支出合計が予算を超過した場合（予算オーバー）、dailyRemainingBudget は負の値を返し NaN にならない", () => {
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const monthBudget = 10000;
    const expenses: Expense[] = [
      { id: "e1", date: "2026-03-01", amount: 15000, createdAt: "" },
    ];

    const metrics = calculateBudgetMetrics(currentDate, monthBudget, expenses, "2026-03-07");

    // 残り予算: 10000 - 15000 = -5000
    // 未入力日数: 31 - 1 = 30
    // 1日あたり: -5000 / 30
    expect(metrics.remaining).toBe(-5000);
    expect(metrics.dailyRemainingBudget).toBe(-5000 / 30);
    expect(Number.isNaN(metrics.dailyRemainingBudget)).toBe(false);
  });

  it("明示的に todayKey を渡した場合、その日基準でメトリクスが算出される", () => {
    const currentDate = new Date("2026-04-01T00:00:00+09:00");
    const customTodayKey = "2026-04-15";
    const monthBudget = 30000;
    const expenses: Expense[] = [
      { id: "e1", date: "2026-04-01", amount: 3000, createdAt: "" },
      { id: "e2", date: "2026-04-15", amount: 1000, createdAt: "" },
    ];

    const metrics = calculateBudgetMetrics(
      currentDate,
      monthBudget,
      expenses,
      customTodayKey
    );

    // 4月は30日
    // 今日(04-15)以外に入力がある日: 04-01 の1日
    // 未入力日数: 30 - 1 = 29
    // 残り予算: 30000 - 4000 = 26000
    expect(metrics.isCurrentMonth).toBe(true);
    expect(metrics.todayExpense).toBe(1000);
    expect(metrics.totalExpense).toBe(4000);
    expect(metrics.unenteredDays).toBe(29);
    expect(metrics.dailyRemainingBudget).toBe(26000 / 29);
  });

  it("月初日で支出が0件の場合、unenteredDaysは当月総日数となり dailyRemainingBudget は dailyBudget と一致する", () => {
    const currentDate = new Date("2026-05-01T00:00:00+09:00");
    const monthBudget = 31000;
    const todayKey = "2026-05-01";

    const metrics = calculateBudgetMetrics(currentDate, monthBudget, [], todayKey);

    // 5月は31日
    expect(metrics.unenteredDays).toBe(31);
    expect(metrics.dailyBudget).toBe(1000);
    expect(metrics.dailyRemainingBudget).toBe(1000);
    expect(metrics.totalExpense).toBe(0);
    expect(metrics.todayExpense).toBe(0);
  });

  it("月末日（例: 3月31日）で今日以外の30日すべてに入力がある場合、今日例外ルールにより unenteredDays は 1 になり、dailyRemainingBudget は残り全額となる", () => {
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const lastDayKey = "2026-03-31";
    const monthBudget = 31000;

    // 03-01 から 03-30 までの30日分入力を作成
    const expenses: Expense[] = Array.from({ length: 30 }, (_, i) => {
      const day = String(i + 1).padStart(2, "0");
      return {
        id: `e-${day}`,
        date: `2026-03-${day}`,
        amount: 500,
        createdAt: "",
      };
    });

    const metrics = calculateBudgetMetrics(
      currentDate,
      monthBudget,
      expenses,
      lastDayKey
    );

    // 支出合計: 30 * 500 = 15000
    // 残り予算: 31000 - 15000 = 16000
    // unenteredDays: 31 - 30 = 1（今日31日のみ）
    expect(metrics.unenteredDays).toBe(1);
    expect(metrics.remaining).toBe(16000);
    expect(metrics.dailyRemainingBudget).toBe(16000);
  });

  it("unenteredDays が 0 の場合、dailyRemainingBudget は 0 になり Infinity にならない", () => {
    const pastDate = new Date("2026-02-01T00:00:00+09:00"); // 過去月（isCurrentMonth === false）
    const monthBudget = 30000;

    const metrics = calculateBudgetMetrics(
      pastDate,
      monthBudget,
      [],
      "2026-03-01"
    );

    expect(metrics.unenteredDays).toBe(0);
    expect(metrics.dailyRemainingBudget).toBe(0);
    expect(Number.isFinite(metrics.dailyRemainingBudget)).toBe(true);
  });

  it("今日より前の 0 円の入力は、残り日数に含めず、1日あたり使える金額が増える", () => {
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const withoutZero = calculateBudgetMetrics(currentDate, 31000, [], "2026-03-07");
    const withZero = calculateBudgetMetrics(currentDate, 31000, [
      { id: "z1", date: "2026-03-03", amount: 0, createdAt: "" },
      { id: "z2", date: "2026-03-04", amount: 0, createdAt: "" },
    ], "2026-03-07");

    // 0 円は支出合計に影響せず、未入力日数だけが 31 -> 29 に減る
    expect(withZero.totalExpense).toBe(0);
    expect(withZero.remaining).toBe(31000);
    expect(withZero.unenteredDays).toBe(29);
    expect(withZero.dailyRemainingBudget).toBe(31000 / 29);
    expect(withZero.dailyRemainingBudget).toBeGreaterThan(
      withoutZero.dailyRemainingBudget,
    );
  });

  it("今日の 0 円は、残り日数に影響しない", () => {
    const currentDate = new Date("2026-03-01T00:00:00+09:00");
    const metrics = calculateBudgetMetrics(currentDate, 31000, [
      { id: "z1", date: "2026-03-07", amount: 0, createdAt: "" },
    ], "2026-03-07");

    expect(metrics.unenteredDays).toBe(31);
    expect(metrics.dailyRemainingBudget).toBe(1000);
  });
});
