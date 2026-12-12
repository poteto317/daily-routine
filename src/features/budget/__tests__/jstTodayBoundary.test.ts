/**
 * TZ=UTC で実行すること（`npx cross-env TZ=UTC jest --forceExit src/features/budget/__tests__/jstTodayBoundary.test.ts`）。
 * `npm test` は package.json で TZ=Asia/Tokyo を上書きするため使わない。
 * Asia/Tokyo ではローカル日と JST 日が一致し、旧実装も緑になる。
 */
import { getTodayString } from "@/lib/storage/core";
import { createExpenseAddHandler } from "../budgetMutationActions";
import {
  getDefaultExpenseDate,
  isBeforeToday,
  isCurrentMonthDate,
  jstTodayKeyToMonthDate,
  toDateKey,
} from "../utils/date";
import { isExpenseAmountAllowedOnDate } from "../utils/expenseAmountRule";
import { calculateBudgetMetrics } from "../utils/metrics";

jest.mock("../storage", () => ({
  addExpense: jest.fn(),
  deleteExpense: jest.fn(),
  updateExpense: jest.fn(),
}));

jest.mock("../budgetPageStateHelpers", () => ({
  ...jest.requireActual("../budgetPageStateHelpers"),
  getMonthStateSnapshot: jest.fn(() => ({
    monthKey: "2026-03",
    expenses: [],
    defaultExpenseDate: "2026-03-08",
  })),
}));

import { addExpense } from "../storage";

describe("予算の今日判定は TZ=UTC でも JST（getTodayString）に揃う", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  const isUtc =
    new Date("2026-03-07T15:30:00.000Z").getTimezoneOffset() === 0;

  beforeAll(() => {
    if (!isUtc) {
      // npm test は TZ=Asia/Tokyo。CI / verify は npm run test:budget-jst-boundary（TZ=UTC）
      console.warn(
        "jstTodayBoundary: skip assertions under non-UTC (use npm run test:budget-jst-boundary)",
      );
    }
  });

  it("UTC 深夜付近でローカル日≠JST 日のとき、画面・保存の 0 円とメトリクスが getTodayString と一致する", () => {
    if (!isUtc) {
      return;
    }
    // UTC 2026-03-07 15:30 = JST 2026-03-08 00:30。ローカル（UTC）日は 03-07、JST は 03-08。
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T15:30:00.000Z"));

    const jstToday = getTodayString();
    expect(jstToday).toBe("2026-03-08");
    expect(toDateKey(new Date())).toBe("2026-03-07");

    expect(isBeforeToday("2026-03-07", jstToday)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-07", jstToday)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-08", jstToday)).toBe(false);

    // 保存経路: createExpenseAddHandler → getTodayString → buildExpensePayload
    createExpenseAddHandler({
      expenseDraft: { amount: "0", categoryId: "" },
      expenseDate: "2026-03-07",
      currentDate: jstTodayKeyToMonthDate(jstToday),
      setExpenses: jest.fn(),
      closeExpenseForm: jest.fn(),
    })();
    expect(addExpense).toHaveBeenCalledWith("2026-03-07", 0, undefined);

    createExpenseAddHandler({
      expenseDraft: { amount: "0", categoryId: "" },
      expenseDate: "2026-03-08",
      currentDate: jstTodayKeyToMonthDate(jstToday),
      setExpenses: jest.fn(),
      closeExpenseForm: jest.fn(),
    })();
    expect(addExpense).toHaveBeenCalledTimes(1);

    const currentDate = jstTodayKeyToMonthDate(jstToday);
    expect(isCurrentMonthDate(currentDate, jstToday)).toBe(true);
    expect(getDefaultExpenseDate(currentDate, jstToday)).toBe(jstToday);

    const metrics = calculateBudgetMetrics(currentDate, 31000, [], jstToday);
    expect(metrics.isCurrentMonth).toBe(true);
    expect(metrics.todayExpense).toBe(0);
  });
});
