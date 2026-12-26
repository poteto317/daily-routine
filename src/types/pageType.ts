/** ページの種類 */
export type PageType =
  | "home"
  | "journal"
  | "weekly-log"
  | "settings"
  | "calendar"
  | "statistics"
  | "pomodoro"
  | "worktracker"
  | "weight-tracker"
  | "workout-tracker"
  | "weather"
  | "meal"
  | "shopping-list"
  | "budget"
  | "budget-category-management"
  | "budget-allowance-settings"
  | "budget-summary"
  | "preset"
  | "todo-lists"
  | "todo-list-management"
  | "todo-category-management"
  | "sync-management"
  | "test-matrix"
  | "account-admin"
  | "bug-report";

/** 有効なページ一覧 */
export const VALID_PAGES: PageType[] = [
  "home",
  "journal",
  "weekly-log",
  "settings",
  "calendar",
  "statistics",
  "pomodoro",
  "worktracker",
  "weight-tracker",
  "workout-tracker",
  "weather",
  "meal",
  "shopping-list",
  "budget",
  "budget-category-management",
  "budget-allowance-settings",
  "budget-summary",
  "preset",
  "todo-lists",
  "todo-list-management",
  "todo-category-management",
  "sync-management",
  "test-matrix",
  "account-admin",
  "bug-report",
];
