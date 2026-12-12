import { getTodayString } from "@/lib/storage/core";
import type { Expense } from "@/types/routine";
import { getMonthStateSnapshot } from "./budgetPageStateHelpers";
import { createBudgetMonthNavigationDate } from "./budgetViewStateActions";
import { navigateBudgetMonth, syncBudgetMonthData } from "./stateActions";

type SetValue<T> = (value: T) => void;

export const createBudgetMonthSyncAction = (params: {
  setExpenses: SetValue<Expense[]>;
  setExpenseDate: SetValue<string>;
}) => {
  const { setExpenses, setExpenseDate } = params;

  return (date: Date, todayKey: string = getTodayString()) => {
    syncBudgetMonthData({
      date,
      getSnapshot: (d) => getMonthStateSnapshot(d, todayKey),
      setExpenses,
      setExpenseDate,
    });
  };
};

export const createBudgetMonthNavigationHandler = (params: {
  direction: "current" | "next" | "previous";
  currentDate: Date;
  setCurrentDate: SetValue<Date>;
  syncMonthData: (date: Date, todayKey?: string) => void;
}) => {
  const { direction, currentDate, setCurrentDate, syncMonthData } = params;

  return () => {
    const todayKey = getTodayString();
    navigateBudgetMonth({
      nextDate: createBudgetMonthNavigationDate({
        direction,
        currentDate,
        todayKey,
      }),
      setCurrentDate,
      syncMonthData: (date) => syncMonthData(date, todayKey),
    });
  };
};
