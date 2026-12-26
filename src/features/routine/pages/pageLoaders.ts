import type { ComponentType } from "react";
import type { PageType } from "./types";

export type FeaturePageType = Exclude<PageType, "home">;

/** 画面ごとのコードの読み込み。画面を開くまで（または先読みするまで）取得しない。 */
export const PAGE_LOADERS: Record<
  FeaturePageType,
  () => Promise<ComponentType>
> = {
  settings: () =>
    import("@/features/settings/SettingsPage").then(
      (module) => module.SettingsPage,
    ),
  calendar: () =>
    import("@/features/calendar/AchievementCalendar").then(
      (module) => module.AchievementCalendar,
    ),
  statistics: () =>
    import("@/features/statistics/StatisticsPage").then(
      (module) => module.StatisticsPage,
    ),
  pomodoro: () =>
    import("@/features/pomodoro/PomodoroPage").then(
      (module) => module.PomodoroPage,
    ),
  worktracker: () =>
    import("@/features/work-tracker/WorkTrackerPage").then(
      (module) => module.WorkTrackerPage,
    ),
  journal: () =>
    import("@/features/journal/JournalPage").then(
      (module) => module.JournalPage,
    ),
  "weekly-log": () =>
    import("@/features/journal/weekly/WeeklyLogPage").then(
      (module) => module.WeeklyLogPage,
    ),
  "weight-tracker": () =>
    import("@/features/weight-tracker/WeightTrackerPage").then(
      (module) => module.WeightTrackerPage,
    ),
  "workout-tracker": () =>
    import("@/features/workout-tracker/WorkoutTrackerPage").then(
      (module) => module.WorkoutTrackerPage,
    ),
  meal: () =>
    import("@/features/meal/MealPage").then((module) => module.MealPage),
  "shopping-list": () =>
    import("@/features/shopping").then((module) => module.ShoppingPage),
  budget: () =>
    import("@/features/budget/BudgetPage").then((module) => module.BudgetPage),
  "budget-category-management": () =>
    import("@/features/budget/components/BudgetCategoryManagementPage").then(
      (module) => module.BudgetCategoryManagementPage,
    ),
  "budget-allowance-settings": () =>
    import("@/features/budget/components/BudgetAllowanceSettingsPage").then(
      (module) => module.BudgetAllowanceSettingsPage,
    ),
  "budget-summary": () =>
    import("@/features/budget/components/BudgetSummaryPage").then(
      (module) => module.BudgetSummaryPage,
    ),
  weather: () =>
    import("@/features/weather/WeatherPage").then(
      (module) => module.WeatherPage,
    ),
  preset: () =>
    import("@/features/preset/PresetPage").then((module) => module.PresetPage),
  "todo-lists": () =>
    import("@/features/todo-lists/TodoListsPage").then(
      (module) => module.TodoListsPage,
    ),
  "todo-list-management": () =>
    import("@/features/todo-lists/TodoListManagementPage").then(
      (module) => module.TodoListManagementPage,
    ),
  "todo-category-management": () =>
    import("@/features/todo-lists/TodoCategoryManagementPage").then(
      (module) => module.TodoCategoryManagementPage,
    ),
  "sync-management": () =>
    import("@/features/sync/SyncManagementPage").then(
      (module) => module.SyncManagementPage,
    ),
  "test-matrix": () =>
    import("@/features/test-matrix/TestMatrixPage").then(
      (module) => module.TestMatrixPage,
    ),
  "account-admin": () =>
    import("@/features/account-admin/AccountAdminPage").then(
      (module) => module.AccountAdminPage,
    ),
  "bug-report": () =>
    import("@/features/bug-report/components/BugReportPage").then(
      (module) => module.BugReportPage,
    ),
};

const loadedPages = new Map<FeaturePageType, ComponentType>();

/** 画面のコードを読み込み、済んだ部品を控える。 */
export const loadPage = async (
  page: FeaturePageType,
): Promise<ComponentType> => {
  const component = await PAGE_LOADERS[page]();
  loadedPages.set(page, component);
  return component;
};

/** 読み込みが済んでいる画面の部品。済んでいれば、読み込み中の表示を挟まずに描ける。 */
export const getLoadedPage = (
  page: FeaturePageType,
): ComponentType | undefined => loadedPages.get(page);

/** メニューの項目に触れた時点で呼ぶ。失敗しても、開くときに読み込み直す。 */
export const preloadPage = async (page: PageType): Promise<void> => {
  if (page === "home") return;
  await loadPage(page).catch(() => {});
};

/** テスト用に、読み込みの控えを消す。 */
export const clearLoadedPagesForTest = (): void => {
  loadedPages.clear();
};
