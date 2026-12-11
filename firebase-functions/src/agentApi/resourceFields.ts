import type { ResourceName } from "./operations";

/**
 * リソース単位の読取キー ∪ 変更キー。
 * 書き込み時の lastModified は表に含めず、呼び出し側が足す。
 * 未知のリソースは ResourceName の網羅で到達不能。
 */
const RESOURCE_FIELDS = {
  categories: ["budgetCategories"],
  incomeItems: ["budgetIncomeItems"],
  expenseItems: ["budgetExpenseItems"],
  expenses: ["budgetData", "budgetCategories"],
  journalEntries: ["journalHistory"],
  workoutExercises: ["workoutExercises"],
  workoutRecords: ["workoutRecordHistory", "workoutExercises"],
  todoLists: ["todoLists"],
  todoItems: ["todoLists", "todoCategories"],
  todoCategories: ["todoCategories"],
} as const satisfies Record<ResourceName, readonly string[]>;

export const fieldsForResource = (resource: ResourceName): string[] => [
  ...RESOURCE_FIELDS[resource],
];
