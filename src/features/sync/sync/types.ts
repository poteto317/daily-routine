import type {
  AppSettings,
  BudgetCategory,
  BudgetData,
  BudgetExpenseItem,
  BudgetIncomeItem,
  DailyHistory,
  DailyProgress,
  JournalHistory,
  WeeklyLogHistory,
  MealHistory,
  PomodoroHistory,
  Routine,
  RoutinePreset,
  WeightHistory,
  WorkoutRecordHistory,
  WorkoutExercise,
  WorkSessionHistory,
  WorkTemplate,
} from "@/types/routine";
import type { ShoppingItem } from "@/features/shopping/types";
import type { TodoCategory, TodoList } from "@/features/todo-lists/types";

export interface SyncPayload {
  routines: Routine[];
  dailyProgress: DailyProgress | null;
  dailyHistory: Record<string, DailyHistory>;
  settings: AppSettings;
  pomodoroHistory: PomodoroHistory;
  workSessionHistory: WorkSessionHistory;
  workTemplates: WorkTemplate[];
  weightHistory: WeightHistory;
  workoutRecordHistory: WorkoutRecordHistory;
  workoutExercises: WorkoutExercise[];
  journalHistory: JournalHistory;
  weeklyLogHistory: WeeklyLogHistory;
  budgetData: BudgetData;
  budgetCategories: BudgetCategory[];
  budgetIncomeItems: BudgetIncomeItem[];
  budgetExpenseItems: BudgetExpenseItem[];
  mealHistory: MealHistory;
  presets: RoutinePreset[];
  todoLists: TodoList[];
  todoCategories: TodoCategory[];
  shoppingItems: ShoppingItem[];
}

export type SyncData = SyncPayload & {
  lastModified: number;
  deviceId: string;
};

/** 履歴一覧用（本文なし） */
export interface SyncSnapshotMeta {
  id: string;
  uploadedAt: number;
  deviceId: string;
  dailyHistoryMonths?: string[];
}

/** 本文付き履歴（復元・昇格用。agentApi 由来などでは dailyHistory が欠落しうる） */
export interface SyncSnapshot extends SyncSnapshotMeta {
  data: Omit<SyncPayload, "dailyHistory"> & {
    dailyHistory?: SyncPayload["dailyHistory"];
  };
}

export interface SyncStatus {
  isSyncing: boolean;
  lastSyncTime: number | null;
  localLastModified?: number | null;
  remoteLastModified?: number | null;
  hasRemoteChanges: boolean;
  hasLocalChanges?: boolean;
  error: string | null;
}

export type SyncLatestAction =
  | "uploaded"
  | "downloaded"
  | "up-to-date"
  | "no-data";
