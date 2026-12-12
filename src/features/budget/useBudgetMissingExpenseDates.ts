import { useMemo } from "react";
import type { Expense } from "@/types/routine";
import { useJstTodayKey } from "@/hooks/useToday";
import { getMonthKeyFromDateValue, toMonthKey } from "./utils/date";
import { listMissingExpenseDates } from "./utils/missingExpenseDates";

type UseBudgetMissingExpenseDatesParams = {
  /** 表示中の月（useBudgetMonthState の currentDate） */
  currentDate: Date;
  /** 表示中の月の支出（useBudgetMonthState の expenses） */
  expenses: Expense[];
};

/**
 * 表示中の月が今月のときだけ、未入力の日（今月の 1 日〜昨日で支出の記録が無い日）を
 * 昇順の "YYYY-MM-DD" で返す。今月でなければ []。
 *
 * 今日は useJstTodayKey から取り、useMemo の依存に入れる。ページを開いたまま
 * 日付をまたいでも、次の再描画で結果が追いつく。
 * 今月かどうかも同じ今日から判定する（メモ化された metrics.isCurrentMonth は使わない）。
 */
export const useBudgetMissingExpenseDates = ({
  currentDate,
  expenses,
}: UseBudgetMissingExpenseDatesParams): string[] => {
  const todayKey = useJstTodayKey();
  const monthKey = toMonthKey(currentDate);

  // 今月でないときの [] も useMemo の中で返す（フックの呼び出しを条件付きにせず、
  // 再描画のたびに新しい配列を作らない）
  return useMemo(
    () =>
      monthKey === getMonthKeyFromDateValue(todayKey)
        ? listMissingExpenseDates(monthKey, expenses, todayKey)
        : [],
    [monthKey, expenses, todayKey],
  );
};
