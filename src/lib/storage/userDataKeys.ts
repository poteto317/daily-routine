import {
  STORAGE_KEY_BUDGET,
  STORAGE_KEY_BUDGET_CATEGORIES,
  STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
  STORAGE_KEY_BUDGET_INCOME_ITEMS,
} from "@/features/budget/storageKeys";
import { STORAGE_KEY_JOURNAL } from "@/features/journal/storageKeys";
import { STORAGE_KEY_WEEKLY_LOG } from "@/features/journal/weekly/storageKeys";
import { STORAGE_KEY_MEAL } from "@/features/meal/storageKeys";
import { STORAGE_KEY_POMODORO } from "@/features/pomodoro/storageKeys";
import { STORAGE_KEY_PRESETS } from "@/features/preset/storageKeys";
import {
  STORAGE_KEY_HISTORY,
  STORAGE_KEY_PROGRESS,
  STORAGE_KEY_ROUTINES,
} from "@/features/routine/storageKeys";
import { STORAGE_KEY_SHOPPING } from "@/features/shopping/storageKeys";
import { STORAGE_KEY_SETTINGS } from "@/features/settings/storageKeys";
import {
  STORAGE_KEY_SELECTED_TODO_LIST_ID,
  STORAGE_KEY_TODO_CATEGORIES,
  STORAGE_KEY_TODO_LISTS,
} from "@/features/todo-lists/storageKeys";
import { STORAGE_KEY_WEIGHT } from "@/features/weight-tracker/storageKeys";
import {
  STORAGE_KEY_WORK_SESSIONS,
  STORAGE_KEY_WORK_TEMPLATES,
} from "@/features/work-tracker/storageKeys";
import {
  STORAGE_KEY_WORKOUT_EXERCISES,
  STORAGE_KEY_WORKOUT_RECORDS,
} from "@/features/workout-tracker/storageKeys";

export const USER_DATA_KEYS = [
  STORAGE_KEY_ROUTINES,
  STORAGE_KEY_PROGRESS,
  STORAGE_KEY_HISTORY,
  STORAGE_KEY_SETTINGS,
  STORAGE_KEY_POMODORO,
  STORAGE_KEY_WORK_SESSIONS,
  STORAGE_KEY_WORK_TEMPLATES,
  STORAGE_KEY_BUDGET,
  STORAGE_KEY_MEAL,
  STORAGE_KEY_JOURNAL,
  STORAGE_KEY_WEIGHT,
  STORAGE_KEY_PRESETS,
  STORAGE_KEY_SHOPPING,
  STORAGE_KEY_TODO_LISTS,
  STORAGE_KEY_TODO_CATEGORIES,
  STORAGE_KEY_BUDGET_CATEGORIES,
  STORAGE_KEY_BUDGET_INCOME_ITEMS,
  STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
  STORAGE_KEY_WORKOUT_RECORDS,
  STORAGE_KEY_WORKOUT_EXERCISES,
  STORAGE_KEY_WEEKLY_LOG,
  STORAGE_KEY_SELECTED_TODO_LIST_ID,
] as const;
