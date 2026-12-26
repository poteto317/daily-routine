import type { BudgetExpenseItem, BudgetIncomeItem } from "@/types/routine";

export type BudgetItem = BudgetExpenseItem | BudgetIncomeItem;

export const updateBudgetItem = <T extends BudgetItem>(
  items: T[],
  itemId: string,
  name: string,
  amount: number,
): T[] =>
  items.map((item) => (item.id === itemId ? { ...item, name, amount } : item));
