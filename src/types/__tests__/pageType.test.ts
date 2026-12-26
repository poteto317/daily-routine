import { VALID_PAGES } from "@/types/pageType";
import { VALID_PAGES as reexportedValidPages } from "@/features/routine/pages/types";

const expectedPages = [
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

describe("pageType", () => {
  it("有効ページの並びを固定する", () => {
    expect(VALID_PAGES).toEqual(expectedPages);
  });

  it("旧ファイルの再 export は同じ配列を指す", () => {
    expect(reexportedValidPages).toBe(VALID_PAGES);
  });
});
