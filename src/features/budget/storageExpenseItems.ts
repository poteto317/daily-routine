import type { BudgetExpenseItem } from "@/types/routine";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { STORAGE_KEY_BUDGET_EXPENSE_ITEMS } from "./storageKeys";

export const getBudgetExpenseItems = (): BudgetExpenseItem[] => {
  return getStorageItem<BudgetExpenseItem[]>(
    STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
    [],
  );
};

export const saveBudgetExpenseItems = (items: BudgetExpenseItem[]): boolean => {
  return setStorageItem(STORAGE_KEY_BUDGET_EXPENSE_ITEMS, items);
};
