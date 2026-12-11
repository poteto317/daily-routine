import type { BudgetIncomeItem } from "@/types/routine";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { STORAGE_KEY_BUDGET_INCOME_ITEMS } from "./storageKeys";

export const getBudgetIncomeItems = (): BudgetIncomeItem[] => {
  return getStorageItem<BudgetIncomeItem[]>(
    STORAGE_KEY_BUDGET_INCOME_ITEMS,
    [],
  );
};

export const saveBudgetIncomeItems = (items: BudgetIncomeItem[]): boolean => {
  return setStorageItem(STORAGE_KEY_BUDGET_INCOME_ITEMS, items);
};
