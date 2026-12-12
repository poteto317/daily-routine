/**
 * TZ=UTC で実行すること（`npm run test:budget-jst-boundary`）。
 * `npm test` は package.json で TZ=Asia/Tokyo を上書きするため使わない。
 * Asia/Tokyo ではローカル日と JST 日が一致し、旧実装も緑になる。
 */
import { getTodayString } from "@/lib/storage/core";
import {
  createExpenseAddHandler,
  createExpenseUpdateHandler,
} from "../budgetMutationActions";
import { createBudgetMonthNavigationDate } from "../budgetViewStateActions";
import {
  getDefaultExpenseDate,
  isBeforeToday,
  isCurrentMonthDate,
  jstTodayKeyToMonthDate,
  toMonthKey,
} from "../utils/date";

const localDateKey = (date: Date): string => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};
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

import { addExpense, updateExpense } from "../storage";

describe("予算の今日判定は TZ=UTC でも JST（getTodayString）に揃う", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  const isUtc =
    new Date("2026-03-07T15:30:00.000Z").getTimezoneOffset() === 0;

  beforeAll(() => {
    if (!isUtc) {
      console.warn(
        "jstTodayBoundary: skip assertions under non-UTC (use npm run test:budget-jst-boundary)",
      );
    }
  });

  it("UTC 深夜付近でローカル日≠JST 日のとき、追加・更新の 0 円とメトリクスが getTodayString と一致する", () => {
    if (!isUtc) {
      return;
    }
    // UTC 2026-03-07 15:30 = JST 2026-03-08 00:30。ローカル（UTC）日は 03-07、JST は 03-08。
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T15:30:00.000Z"));

    const jstToday = getTodayString();
    expect(jstToday).toBe("2026-03-08");
    expect(localDateKey(new Date())).toBe("2026-03-07");

    expect(isBeforeToday("2026-03-07", jstToday)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-07", jstToday)).toBe(true);
    expect(isExpenseAmountAllowedOnDate(0, "2026-03-08", jstToday)).toBe(false);

    const currentDate = jstTodayKeyToMonthDate(jstToday);

    createExpenseAddHandler({
      expenseDraft: { amount: "0", categoryId: "" },
      expenseDate: "2026-03-07",
      currentDate,
      setExpenses: jest.fn(),
      closeExpenseForm: jest.fn(),
    })();
    expect(addExpense).toHaveBeenCalledWith("2026-03-07", 0, undefined);

    createExpenseAddHandler({
      expenseDraft: { amount: "0", categoryId: "" },
      expenseDate: "2026-03-08",
      currentDate,
      setExpenses: jest.fn(),
      closeExpenseForm: jest.fn(),
    })();
    expect(addExpense).toHaveBeenCalledTimes(1);

    createExpenseUpdateHandler({
      currentMonth: "2026-03",
      editingExpense: {
        id: "e1",
        amount: "0",
        date: "2026-03-07",
        categoryId: "",
      },
      currentDate,
      setExpenses: jest.fn(),
      closeExpenseEdit: jest.fn(),
    })();
    expect(updateExpense).toHaveBeenCalledWith("2026-03", "e1", {
      date: "2026-03-07",
      amount: 0,
      categoryId: undefined,
    });

    createExpenseUpdateHandler({
      currentMonth: "2026-03",
      editingExpense: {
        id: "e2",
        amount: "0",
        date: "2026-03-08",
        categoryId: "",
      },
      currentDate,
      setExpenses: jest.fn(),
      closeExpenseEdit: jest.fn(),
    })();
    expect(updateExpense).toHaveBeenCalledTimes(1);

    expect(isCurrentMonthDate(currentDate, jstToday)).toBe(true);
    expect(getDefaultExpenseDate(currentDate, jstToday)).toBe(jstToday);

    const metrics = calculateBudgetMetrics(currentDate, 31000, [], jstToday);
    expect(metrics.isCurrentMonth).toBe(true);
    expect(metrics.todayExpense).toBe(0);
  });

  it("UTC で JST が翌月になる瞬間、今月ナビと月初は JST 月になる", () => {
    if (!isUtc) {
      return;
    }
    // UTC 2026-03-31 15:30 = JST 2026-04-01 00:30。ローカル月は 3、JST 月は 4。
    jest.useFakeTimers().setSystemTime(new Date("2026-03-31T15:30:00.000Z"));

    const jstToday = getTodayString();
    expect(jstToday).toBe("2026-04-01");
    expect(localDateKey(new Date())).toBe("2026-03-31");
    expect(toMonthKey(new Date())).toBe("2026-03");

    const monthDate = createBudgetMonthNavigationDate({
      direction: "current",
      currentDate: new Date(2026, 2, 1),
      todayKey: jstToday,
    });
    expect(toMonthKey(monthDate)).toBe("2026-04");
    expect(monthDate.getDate()).toBe(1);

    const initial = jstTodayKeyToMonthDate(jstToday);
    expect(toMonthKey(initial)).toBe("2026-04");
    expect(initial.getDate()).toBe(1);
  });
});
