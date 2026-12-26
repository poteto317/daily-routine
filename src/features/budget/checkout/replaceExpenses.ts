import type { BudgetData, Expense } from "@/types/routine";
import { CheckoutConflict } from "./matching";

/** 選んだ支出だけを置き換え、元のIDと表示順、他の月のデータを保つ。 */
export function replaceExpenses(
  data: BudgetData,
  date: string,
  selected: Expense[],
  next: Expense | null,
): BudgetData {
  const month = date.slice(0, 7);
  const current = data.expenses[month] ?? [];
  const ids = new Set(selected.map((expense) => expense.id));
  const updated = current
    .filter((expense) => !ids.has(expense.id) || next?.id === expense.id)
    .map((expense) => (next?.id === expense.id ? next : expense));
  if (next && !ids.has(next.id)) {
    if (
      Object.values(data.expenses).some((rows) =>
        rows.some((e) => e.id === next.id),
      )
    )
      throw new CheckoutConflict();
    updated.push(next);
  }
  return { ...data, expenses: { ...data.expenses, [month]: updated } };
}
