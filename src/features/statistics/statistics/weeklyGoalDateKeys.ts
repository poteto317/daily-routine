import { toJstDateKey } from "@/lib/storage/core";

import {
  addDaysToDateKey,
  getMondayKey as getWeekStartKeyFromDateKey,
} from "@/lib/dateKeyWeek";

export { addDaysToDateKey, getWeekStartKeyFromDateKey };

export const getWeekStartKey = (date: Date): string =>
  getWeekStartKeyFromDateKey(toJstDateKey(date));

export const buildWeekStartKeys = (
  firstWeekStartKey: string,
  lastWeekStartKey: string,
): string[] => {
  const keys: string[] = [];

  for (
    let weekStartKey = firstWeekStartKey;
    weekStartKey <= lastWeekStartKey;
    weekStartKey = addDaysToDateKey(weekStartKey, 7)
  ) {
    keys.push(weekStartKey);
  }

  return keys;
};
