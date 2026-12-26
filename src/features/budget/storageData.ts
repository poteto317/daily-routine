import { type BudgetData } from "@/types/routine";
import {
  getStorageItem,
  getUserScopedKey,
  setStorageItem,
} from "@/lib/storage/core";
import { STORAGE_KEY_BUDGET } from "./storageKeys";
const DEFAULT_BUDGET_DATA: BudgetData = { expenses: {} };

/** 支出の照合では、読み取り失敗をデータ未作成と区別する。 */
export function budgetSnapshot(uid: string): string | null | undefined {
  try {
    return localStorage.getItem(getUserScopedKey(STORAGE_KEY_BUDGET, uid));
  } catch {
    return undefined;
  }
}

export const getBudgetData = (): BudgetData => {
  return getStorageItem<BudgetData>(STORAGE_KEY_BUDGET, DEFAULT_BUDGET_DATA);
};

export const saveBudgetData = (data: BudgetData): boolean =>
  setStorageItem(STORAGE_KEY_BUDGET, data);
