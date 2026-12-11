import type { BudgetCategory } from "@/types/routine";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { STORAGE_KEY_BUDGET_CATEGORIES } from "./storageKeys";

export const getBudgetCategories = (): BudgetCategory[] => {
  return getStorageItem<BudgetCategory[]>(STORAGE_KEY_BUDGET_CATEGORIES, []);
};

export const saveBudgetCategories = (categories: BudgetCategory[]): void => {
  setStorageItem(STORAGE_KEY_BUDGET_CATEGORIES, categories);
};
