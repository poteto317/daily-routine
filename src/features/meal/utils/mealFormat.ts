import { compareMealsByDateTimeDesc } from "./compareMealsByDateTimeDesc";
import { type MealRecord, type MealType } from "@/types/routine";
import { getCurrentTime, getTodayString } from "@/lib/storage/core";
import mealTexts from "../locales/ja.json";

export const getTodayDateString = (): string => getTodayString();

export const getCurrentTimeString = (): string => getCurrentTime();

export const getMealTypeLabel = (mealType: MealType): string =>
  mealTexts.mealTypes.labels[mealType];

export const getMealTypeIcon = (mealType: MealType): string =>
  mealTexts.mealTypes.icons[mealType];

export const sortMealsByDateTimeDesc = (
  records: MealRecord[],
): MealRecord[] => {
  return records.slice().sort(compareMealsByDateTimeDesc);
};

export const sortMealsByTimeAsc = (records: MealRecord[]): MealRecord[] => {
  return records.slice().sort((a, b) => a.time.localeCompare(b.time));
};
