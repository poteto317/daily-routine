import type { Expense } from "@/types/routine";
import type { MonthStateSnapshot } from "./budgetPageStateHelpers";
import { jstTodayKeyToMonthDate, shiftMonthToFirstDay } from "./utils/date";

export type BudgetViewState = {
  currentDate: Date;
  expenses: Expense[];
  showExpenseForm: boolean;
  expenseAmount: string;
  expenseCategoryId: string;
  expenseDate: string;
};

type BudgetNavigationDirection = "current" | "next" | "previous";

export const createInitialBudgetViewState = (
  initialDate: Date,
  initialSnapshot: MonthStateSnapshot,
): BudgetViewState => {
  return {
    currentDate: initialDate,
    expenses: initialSnapshot.expenses,
    showExpenseForm: false,
    expenseAmount: "",
    expenseCategoryId: "",
    expenseDate: initialSnapshot.defaultExpenseDate,
  };
};

/**
 * 月ナビ先の Date。direction が current のときは JST 今日キーの月初。
 * todayKey は呼び出し側が渡す（ここでは時計を読まない）。
 * 戻り値の Date を toJstDateKey に渡さないこと（暦 Date）。
 */
export const createBudgetMonthNavigationDate = (params: {
  direction: BudgetNavigationDirection;
  currentDate: Date;
  todayKey: string;
}): Date => {
  const { direction, currentDate, todayKey } = params;

  switch (direction) {
    case "current":
      return jstTodayKeyToMonthDate(todayKey);
    case "next":
      return shiftMonthToFirstDay(currentDate, 1);
    case "previous":
      return shiftMonthToFirstDay(currentDate, -1);
  }
};

export const createOpenedExpenseFormState = () => {
  return {
    showExpenseForm: true,
  };
};
