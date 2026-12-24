import type { MealRecord } from "@/types/routine";

export const compareMealsByDateTimeDesc = (a: MealRecord, b: MealRecord) =>
  b.date.localeCompare(a.date) || b.time.localeCompare(a.time);
