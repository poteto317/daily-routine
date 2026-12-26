import { generateId } from "@/lib/storage/core";
import type { Expense } from "@/types/routine";
import type { ExpensePayload } from "./budgetPageStateLogic";
import { getBudgetData, saveBudgetData } from "./storageData";
import { reconcileExpenseLinks } from "./expenseLinks";
import { formatTimeOfDay } from "./utils/date";

export const getMonthlyExpenses = (month: string): Expense[] => {
  const data = getBudgetData();
  return (data.expenses[month] ?? []).map(reconcileExpenseLinks);
};

export const createExpense = (
  { date, amount, categoryId }: ExpensePayload,
  origin: NonNullable<Expense["origin"]>,
): Expense => {
  // 作成時刻と一覧で使う時刻は、同じ瞬間から求める。
  const now = new Date();
  return {
    id: generateId("expense"),
    date,
    amount,
    categoryId,
    origin,
    createdAt: now.toISOString(),
    usedTime: formatTimeOfDay(now),
  };
};

export const addExpense = (
  date: string,
  amount: number,
  categoryId?: string,
): boolean => {
  const data = getBudgetData();
  const month = date.substring(0, 7);

  if (!data.expenses[month]) {
    data.expenses[month] = [];
  }

  const expense = createExpense({ date, amount, categoryId }, "manual");
  data.expenses[month].push(expense);

  // 更新通知で失敗しても本体が保存済みなら再試行で重複させない。
  return (
    saveBudgetData(data) ||
    getMonthlyExpenses(month).some((saved) => saved.id === expense.id)
  );
};

export const updateExpense = (
  month: string,
  expenseId: string,
  updates: Partial<
    Pick<Expense, "date" | "amount" | "categoryId" | "usedTime">
  >,
): void => {
  const data = getBudgetData();
  const monthExpenses = data.expenses[month];

  if (!monthExpenses) return;

  const existing = monthExpenses.find((expense) => expense.id === expenseId);

  if (!existing) return;

  // updates に含まれないキーは既存の値を保持する（例えば categoryId を
  // 省略した場合はカテゴリを変更しない。undefined を明示的に渡した場合は
  // カテゴリを未設定にクリアする）
  // 先に外部からの訂正を反映し、値を元に戻しても古い関連を復活させない。
  const updated = reconcileExpenseLinks({
    ...reconcileExpenseLinks(existing),
    ...updates,
  });
  const nextMonth = updated.date.substring(0, 7);

  if (nextMonth === month) {
    // 月をまたがない場合は配列内の並び順を保ったまま該当要素だけ書き換える
    data.expenses[month] = monthExpenses.map((expense) =>
      expense.id === expenseId ? updated : expense,
    );
    saveBudgetData(data);
    return;
  }

  // 日付の変更で月をまたぐ場合は、旧月バケットから除去してから
  // 新しい日付の月バケットへ入れ直す
  data.expenses[month] = monthExpenses.filter(
    (expense) => expense.id !== expenseId,
  );

  if (!data.expenses[nextMonth]) {
    data.expenses[nextMonth] = [];
  }

  data.expenses[nextMonth].push(updated);

  saveBudgetData(data);
};

export const deleteExpense = (month: string, expenseId: string): void => {
  const data = getBudgetData();

  if (!data.expenses[month]) return;

  data.expenses[month] = data.expenses[month].filter(
    (expense) => expense.id !== expenseId,
  );
  saveBudgetData(data);
};

export const getMonthlyTotalExpense = (month: string): number => {
  return getMonthlyExpenses(month).reduce(
    (sum, expense) => sum + expense.amount,
    0,
  );
};
