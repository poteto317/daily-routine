import { useMemo } from "react";
import { getTodayString } from "@/lib/storage/core";
import { getMonthStateSnapshot } from "./budgetPageStateHelpers";
import { createInitialBudgetViewState } from "./budgetViewStateActions";
import { jstTodayKeyToMonthDate } from "./utils/date";

export const useBudgetPageInitialState = () => {
  return useMemo(() => {
    const todayKey = getTodayString();
    const initialDate = jstTodayKeyToMonthDate(todayKey);
    const initialSnapshot = getMonthStateSnapshot(initialDate, todayKey);

    return createInitialBudgetViewState(initialDate, initialSnapshot);
  }, []);
};
