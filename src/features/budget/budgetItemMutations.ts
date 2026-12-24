import { normalizeCategoryName } from "@/lib/normalizeCategoryName";
import type { BudgetExpenseItem, BudgetIncomeItem } from "@/types/routine";

export type BudgetItem = BudgetExpenseItem | BudgetIncomeItem;

export const addBudgetItem = <T extends BudgetItem>(
  items: T[],
  name: string,
  create: (normalized: string) => T,
): T[] => {
  const normalized = normalizeCategoryName(name);
  return normalized ? [...items, create(normalized)] : items;
};

export const updateBudgetItem = <T extends BudgetItem>(
  items: T[],
  itemId: string,
  name: string,
  amount: number,
): T[] =>
  items.map((item) => (item.id === itemId ? { ...item, name, amount } : item));

export const removeBudgetItem = <T extends BudgetItem>(
  items: T[],
  itemId: string,
): T[] => items.filter((item) => item.id !== itemId);
