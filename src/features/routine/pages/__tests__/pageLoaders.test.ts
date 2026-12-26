import {
  clearLoadedPagesForTest,
  getLoadedPage,
  loadPage,
  PAGE_LOADERS,
  preloadPage,
  type FeaturePageType,
} from "../pageLoaders";
import { VALID_PAGES } from "../types";

const PAGES: [FeaturePageType, () => Promise<object>, string][] = [
  [
    "settings",
    () => import("@/features/settings/SettingsPage"),
    "SettingsPage",
  ],
  [
    "calendar",
    () => import("@/features/calendar/AchievementCalendar"),
    "AchievementCalendar",
  ],
  [
    "statistics",
    () => import("@/features/statistics/StatisticsPage"),
    "StatisticsPage",
  ],
  [
    "pomodoro",
    () => import("@/features/pomodoro/PomodoroPage"),
    "PomodoroPage",
  ],
  [
    "worktracker",
    () => import("@/features/work-tracker/WorkTrackerPage"),
    "WorkTrackerPage",
  ],
  ["journal", () => import("@/features/journal/JournalPage"), "JournalPage"],
  [
    "weekly-log",
    () => import("@/features/journal/weekly/WeeklyLogPage"),
    "WeeklyLogPage",
  ],
  [
    "weight-tracker",
    () => import("@/features/weight-tracker/WeightTrackerPage"),
    "WeightTrackerPage",
  ],
  [
    "workout-tracker",
    () => import("@/features/workout-tracker/WorkoutTrackerPage"),
    "WorkoutTrackerPage",
  ],
  ["meal", () => import("@/features/meal/MealPage"), "MealPage"],
  ["shopping-list", () => import("@/features/shopping"), "ShoppingPage"],
  ["budget", () => import("@/features/budget/BudgetPage"), "BudgetPage"],
  [
    "budget-category-management",
    () => import("@/features/budget/components/BudgetCategoryManagementPage"),
    "BudgetCategoryManagementPage",
  ],
  [
    "budget-allowance-settings",
    () => import("@/features/budget/components/BudgetAllowanceSettingsPage"),
    "BudgetAllowanceSettingsPage",
  ],
  [
    "budget-summary",
    () => import("@/features/budget/components/BudgetSummaryPage"),
    "BudgetSummaryPage",
  ],
  ["weather", () => import("@/features/weather/WeatherPage"), "WeatherPage"],
  ["preset", () => import("@/features/preset/PresetPage"), "PresetPage"],
  [
    "todo-lists",
    () => import("@/features/todo-lists/TodoListsPage"),
    "TodoListsPage",
  ],
  [
    "todo-list-management",
    () => import("@/features/todo-lists/TodoListManagementPage"),
    "TodoListManagementPage",
  ],
  [
    "todo-category-management",
    () => import("@/features/todo-lists/TodoCategoryManagementPage"),
    "TodoCategoryManagementPage",
  ],
  [
    "sync-management",
    () => import("@/features/sync/SyncManagementPage"),
    "SyncManagementPage",
  ],
  [
    "test-matrix",
    () => import("@/features/test-matrix/TestMatrixPage"),
    "TestMatrixPage",
  ],
  [
    "account-admin",
    () => import("@/features/account-admin/AccountAdminPage"),
    "AccountAdminPage",
  ],
  [
    "bug-report",
    () => import("@/features/bug-report/components/BugReportPage"),
    "BugReportPage",
  ],
];

afterEach(() => {
  jest.restoreAllMocks();
  clearLoadedPagesForTest();
});

describe("pageLoaders", () => {
  it.each(PAGES)(
    "%s の画面の部品を読み込んで控える",
    async (page, load, name) => {
      const expected = (await load())[name as never];
      expect(expected).toBeInstanceOf(Function);
      expect(getLoadedPage(page)).toBeUndefined();
      await expect(loadPage(page)).resolves.toBe(expected);
      expect(getLoadedPage(page)).toBe(expected);
    },
  );

  it("VALID_PAGES は home と読み込める全画面に一致する（足し忘れるとメニューの項目とページ復元が home に戻る）", () => {
    expect(new Set(VALID_PAGES)).toEqual(
      new Set(["home", ...Object.keys(PAGE_LOADERS)]),
    );
    expect(PAGES.map(([page]) => page)).toEqual(Object.keys(PAGE_LOADERS));
  });

  it("先読みの失敗を捨て、次に開くときは読み込み直す", async () => {
    const Page = () => null;
    const load = jest
      .spyOn(PAGE_LOADERS, "settings")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(Page);
    await expect(preloadPage("settings")).resolves.toBeUndefined();
    expect(getLoadedPage("settings")).toBeUndefined();

    await expect(loadPage("settings")).resolves.toBe(Page);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
