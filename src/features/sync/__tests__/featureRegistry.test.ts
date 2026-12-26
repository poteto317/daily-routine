import { USER_DATA_KEYS } from "@/lib/storage/userDataKeys";
import {
  collectRegisteredSyncData,
  saveRegisteredSyncData,
} from "../sync/featureRegistry";
import type { SyncPayload } from "../sync/types";
import * as budgetStorage from "@/features/budget/storage";
import * as journalStorage from "@/features/journal/storage";
import * as mealStorage from "@/features/meal/storage";
import * as pomodoroStorage from "@/features/pomodoro/storage";
import * as presetStorage from "@/features/preset/storage";
import * as routineStorage from "@/features/routine/storage";
import * as settingsStorage from "@/features/settings/storage";
import * as todoStorage from "@/features/todo-lists/storage";
import * as weightTrackerStorage from "@/features/weight-tracker/storage";
import * as workTrackerStorage from "@/features/work-tracker/storage";
import * as workoutTrackerStorage from "@/features/workout-tracker/storage";

jest.mock("@/features/budget/storage");
jest.mock("@/features/journal/storage");
jest.mock("@/features/meal/storage");
jest.mock("@/features/pomodoro/storage");
jest.mock("@/features/preset/storage");
jest.mock("@/features/routine/storage");
jest.mock("@/features/settings/storage");
jest.mock("@/features/todo-lists/storage");
jest.mock("@/features/weight-tracker/storage");
jest.mock("@/features/work-tracker/storage");
jest.mock("@/features/workout-tracker/storage");

/**
 * SyncPayload にフィールドを足すと、このオブジェクトの不足でコンパイルが落ちる。
 * 実行時の比較は件数ではなく集合の完全一致。
 */
const SYNC_PAYLOAD_KEYS = {
  routines: true,
  dailyProgress: true,
  dailyHistory: true,
  settings: true,
  pomodoroHistory: true,
  workSessionHistory: true,
  workTemplates: true,
  weightHistory: true,
  workoutRecordHistory: true,
  workoutExercises: true,
  journalHistory: true,
  weeklyLogHistory: true,
  budgetData: true,
  budgetCategories: true,
  budgetIncomeItems: true,
  budgetExpenseItems: true,
  mealHistory: true,
  presets: true,
  todoLists: true,
  todoCategories: true,
  shoppingItems: true,
} as const satisfies Record<keyof SyncPayload, true>;

const SYNC_STORAGE_KEYS = [
  "daily-routines",
  "daily-progress",
  "daily-history",
  "app-settings",
  "pomodoro-history",
  "work-sessions",
  "work-templates",
  "weight-history",
  "workout-records",
  "workout-exercises",
  "journal-history",
  "weekly-log-history",
  "budget-data",
  "budget-categories",
  "budget-income-items",
  "budget-expense-items",
  "meal-history",
  "routine-presets",
  "todo-lists",
  "todo-categories",
  "shopping-items",
] as const;

const sorted = (keys: readonly string[]): string[] => [...keys].sort();

const mockCollectStorage = (): void => {
  (routineStorage.getRoutines as jest.Mock).mockReturnValue([]);
  (routineStorage.getDailyProgress as jest.Mock).mockReturnValue(null);
  (routineStorage.getMonthlyHistory as jest.Mock).mockReturnValue({});
  (settingsStorage.getSettings as jest.Mock).mockReturnValue({});
  (pomodoroStorage.getPomodoroHistory as jest.Mock).mockReturnValue({});
  (workTrackerStorage.getWorkSessionHistory as jest.Mock).mockReturnValue({});
  (workTrackerStorage.getWorkTemplates as jest.Mock).mockReturnValue([]);
  (weightTrackerStorage.getWeightHistory as jest.Mock).mockReturnValue({});
  (workoutTrackerStorage.getWorkoutRecordHistory as jest.Mock).mockReturnValue(
    {},
  );
  (workoutTrackerStorage.getWorkoutExercises as jest.Mock).mockReturnValue([]);
  (journalStorage.getJournalHistory as jest.Mock).mockReturnValue({});
  (journalStorage.getWeeklyLogHistory as jest.Mock).mockReturnValue({});
  (budgetStorage.getBudgetData as jest.Mock).mockReturnValue({ expenses: {} });
  (budgetStorage.getBudgetCategories as jest.Mock).mockReturnValue([]);
  (budgetStorage.getBudgetIncomeItems as jest.Mock).mockReturnValue([]);
  (budgetStorage.getBudgetExpenseItems as jest.Mock).mockReturnValue([]);
  (mealStorage.getMealHistory as jest.Mock).mockReturnValue({});
  (presetStorage.getPresets as jest.Mock).mockReturnValue([]);
  (todoStorage.getTodoLists as jest.Mock).mockReturnValue([]);
  (todoStorage.getTodoCategories as jest.Mock).mockReturnValue([]);
};

describe("featureRegistry のキー集合", () => {
  beforeEach(() => {
    mockCollectStorage();
  });

  it("payload キーが SyncPayload のキーと完全一致する", () => {
    const actual = Object.keys(collectRegisteredSyncData());

    expect(sorted(actual)).toEqual(sorted(Object.keys(SYNC_PAYLOAD_KEYS)));
    expect(new Set(actual).size).toBe(actual.length);
  });

  it("Todo リスト→カテゴリ、運動の記録→種目の順に、元の位置で保存する", () => {
    const calls: string[] = [];
    const recordCall = (storage: object, name: string) => {
      (storage as Record<string, jest.Mock>)[name].mockImplementation(() => {
        calls.push(name);
      });
    };
    recordCall(weightTrackerStorage, "saveWeightHistory");
    recordCall(workoutTrackerStorage, "saveWorkoutRecordHistory");
    recordCall(workoutTrackerStorage, "saveWorkoutExercises");
    recordCall(journalStorage, "saveJournalHistory");
    recordCall(presetStorage, "savePresets");
    recordCall(todoStorage, "saveTodoLists");
    recordCall(todoStorage, "saveTodoCategories");

    saveRegisteredSyncData({});

    expect(calls).toEqual([
      "saveWeightHistory",
      "saveWorkoutRecordHistory",
      "saveWorkoutExercises",
      "saveJournalHistory",
      "savePresets",
      "saveTodoLists",
      "saveTodoCategories",
    ]);
  });

  it("USER_DATA_KEYS から同期用 storageKeys を除くと selected-todo-list-id だけ残る", () => {
    const storageKeys = new Set<string>(SYNC_STORAGE_KEYS);

    expect(USER_DATA_KEYS.filter((key) => !storageKeys.has(key))).toEqual([
      "selected-todo-list-id",
    ]);
    expect(
      [...storageKeys].filter(
        (key) =>
          !USER_DATA_KEYS.includes(key as (typeof USER_DATA_KEYS)[number]),
      ),
    ).toEqual([]);
  });
});
