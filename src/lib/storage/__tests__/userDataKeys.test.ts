import { USER_DATA_KEYS } from "../userDataKeys";

const EXPECTED = [
  "daily-routines",
  "daily-progress",
  "daily-history",
  "app-settings",
  "pomodoro-history",
  "work-sessions",
  "work-templates",
  "budget-data",
  "meal-history",
  "journal-history",
  "weight-history",
  "routine-presets",
  "shopping-items",
  "todo-lists",
  "todo-categories",
  "budget-categories",
  "budget-income-items",
  "budget-expense-items",
  "workout-records",
  "workout-exercises",
  "weekly-log-history",
  "selected-todo-list-id",
] as const;

describe("USER_DATA_KEYS", () => {
  it("設計の22キーと順序・内容が完全一致", () => {
    expect([...USER_DATA_KEYS]).toEqual([...EXPECTED]);
  });
});
