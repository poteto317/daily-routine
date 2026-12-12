import { useMemo } from "react";
import type { Expense } from "@/types/routine";
import { useJstTodayKey } from "@/hooks/useToday";
import { calculateBudgetMetrics } from "./utils/metrics";

type UseBudgetPageMetricsStateParams = {
  currentDate: Date;
  monthBudget: number;
  expenses: Expense[];
};

export const useBudgetPageMetricsState = ({
  currentDate,
  monthBudget,
  expenses,
}: UseBudgetPageMetricsStateParams) => {
  const todayKey = useJstTodayKey();

  return useMemo(
    () =>
      calculateBudgetMetrics(currentDate, monthBudget, expenses, todayKey),
    [currentDate, expenses, monthBudget, todayKey],
  );
};
