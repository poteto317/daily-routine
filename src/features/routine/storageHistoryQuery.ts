import type { DailyHistory, MonthlyHistory } from "@/types/routine";
import type { SetStorageItemOptions } from "@/lib/storage/core";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { STORAGE_KEY_HISTORY } from "./storageKeys";

export const getMonthlyHistory = (): MonthlyHistory => {
  return getStorageItem<MonthlyHistory>(STORAGE_KEY_HISTORY, {});
};

export const saveMonthlyHistory = (
  history: MonthlyHistory,
  options?: SetStorageItemOptions,
): void => {
  setStorageItem(STORAGE_KEY_HISTORY, history, options);
};

export const getDailyHistory = (date: string): DailyHistory | null => {
  const history = getMonthlyHistory();
  return history[date] || null;
};

export const getHistoryForMonth = (
  year: number,
  month: number,
): MonthlyHistory => {
  const allHistory = getMonthlyHistory();
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const filtered: MonthlyHistory = {};

  Object.keys(allHistory).forEach((date) => {
    if (date.startsWith(monthKey)) {
      filtered[date] = allHistory[date];
    }
  });

  return filtered;
};
