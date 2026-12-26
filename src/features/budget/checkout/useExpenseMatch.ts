import { useMemo, useState } from "react";
import {
  matchExpenses,
  positiveYen,
  type ExpenseReview,
  type MatchMode,
} from "./matching";
import { expensesOn, readCheckoutBudget } from "./snapshot";

type Choice = { date: string; amount: number | null; ids: string[] | null };

/** 確認中に表示対象を差し替えない。保存時に当日の支出を突き合わせる。 */
export function useExpenseMatch(
  mode: MatchMode,
  date: string,
  amount: number | null,
) {
  const [data, setData] = useState(readCheckoutBudget);
  const [choice, setChoice] = useState<Choice | null>(null);
  if (choice && (choice.date !== date || choice.amount !== amount))
    setChoice(null);
  const day = useMemo(
    () => (data ? expensesOn(data, date) : null),
    [data, date],
  );
  const { candidates, suggested } = useMemo(
    () =>
      day && positiveYen(amount)
        ? matchExpenses(mode, day, amount)
        : { candidates: [], suggested: null },
    [mode, day, amount],
  );
  const ids = choice ? choice.ids : suggested;
  const review: ExpenseReview | null = day && ids ? { date, day, ids } : null;
  const selected = candidates.filter((expense) => ids?.includes(expense.id));
  function select(id: string | null) {
    if (id === null) return setChoice({ date, amount, ids: [] });
    if (mode === "purchase") return setChoice({ date, amount, ids: [id] });
    const next = ids?.includes(id)
      ? ids.filter((value) => value !== id)
      : [...(ids ?? []), id];
    setChoice({ date, amount, ids: next.length ? next : null });
  }
  function refresh() {
    setData(readCheckoutBudget());
    setChoice(null);
  }
  return {
    mode,
    date,
    amount,
    day,
    review,
    candidates,
    selected,
    select,
    refresh,
    automatic: !choice && selected.length === 1,
  };
}
export type ExpenseMatch = ReturnType<typeof useExpenseMatch>;
