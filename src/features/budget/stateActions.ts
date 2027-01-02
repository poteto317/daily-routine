import { deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_BUDGET } from "./storageKeys";
import type { Expense } from "@/types/routine";
import {
  EMPTY_EXPENSE_DRAFT,
  expenseDraftFromEditing,
  type EditingExpense,
  type ExpenseFormDraft,
} from "./expenseFormModels";
import type { MonthStateSnapshot } from "./budgetPageStateHelpers";
import type {
  buildExpensePayload,
  ExpensePayload,
} from "./budgetPageStateLogic";

type SetValue<T> = (value: T) => void;

const applyMonthSnapshot = (params: {
  snapshot: MonthStateSnapshot;
  setExpenses: SetValue<Expense[]>;
  setExpenseDate: SetValue<string>;
}): void => {
  const { snapshot, setExpenses, setExpenseDate } = params;

  setExpenses(snapshot.expenses);
  setExpenseDate(snapshot.defaultExpenseDate);
};

export const syncBudgetMonthData = (params: {
  date: Date;
  getSnapshot: (date: Date) => MonthStateSnapshot;
  setExpenses: SetValue<Expense[]>;
  setExpenseDate: SetValue<string>;
}): MonthStateSnapshot => {
  const { date, getSnapshot, setExpenses, setExpenseDate } = params;
  const snapshot = getSnapshot(date);

  applyMonthSnapshot({
    snapshot,
    setExpenses,
    setExpenseDate,
  });

  return snapshot;
};

export const closeExpenseInputForm = (params: {
  setShowExpenseForm: SetValue<boolean>;
  patchExpenseDraft: (patch: Partial<ExpenseFormDraft>) => void;
}): void => {
  const { setShowExpenseForm, patchExpenseDraft } = params;

  setShowExpenseForm(false);
  patchExpenseDraft(EMPTY_EXPENSE_DRAFT);
};

export const navigateBudgetMonth = (params: {
  nextDate: Date;
  setCurrentDate: SetValue<Date>;
  syncMonthData: (date: Date) => void;
}): void => {
  const { nextDate, setCurrentDate, syncMonthData } = params;

  setCurrentDate(nextDate);
  syncMonthData(nextDate);
};

type ExpenseRefreshArgs = {
  currentDate: Date;
  getSnapshot: (date: Date) => MonthStateSnapshot;
  setExpenses: SetValue<Expense[]>;
};

type ExpenseInputArgs = ExpenseRefreshArgs & {
  todayKey: string;
  buildPayload: typeof buildExpensePayload;
};

// 支出変更後は一覧だけ更新し、入力中の日付はそのまま残す。
const refreshExpenses = ({
  currentDate,
  getSnapshot,
  setExpenses,
}: ExpenseRefreshArgs) => {
  setExpenses(getSnapshot(currentDate).expenses);
};

export const addExpenseFromInput = (
  params: ExpenseInputArgs & {
    draft: ExpenseFormDraft;
    expenseDate: string;
    saveExpense: (date: string, amount: number, categoryId?: string) => void;
    closeExpenseForm: () => void;
  },
): boolean => {
  const {
    draft,
    expenseDate,
    todayKey,
    buildPayload,
    saveExpense,
    closeExpenseForm,
  } = params;
  const payload = buildPayload({
    draft,
    expenseDate,
    todayKey,
  });

  if (!payload) {
    return false;
  }

  saveExpense(payload.date, payload.amount, payload.categoryId);
  refreshExpenses(params);
  closeExpenseForm();
  return true;
};

export const updateExpenseFromInput = (
  params: ExpenseInputArgs & {
    currentMonth: string;
    editingExpense: EditingExpense;
    saveExpense: (
      monthKey: string,
      expenseId: string,
      updates: ExpensePayload,
    ) => void;
    closeExpenseEdit: () => void;
  },
): boolean => {
  const {
    currentMonth,
    editingExpense,
    todayKey,
    buildPayload,
    saveExpense,
    closeExpenseEdit,
  } = params;
  if (!editingExpense.id) {
    return false;
  }
  const payload = buildPayload({
    draft: expenseDraftFromEditing(editingExpense),
    expenseDate: editingExpense.date,
    todayKey,
  });

  if (!payload) {
    return false;
  }

  saveExpense(currentMonth, editingExpense.id, {
    date: payload.date,
    amount: payload.amount,
    categoryId: payload.categoryId,
  });
  refreshExpenses(params);
  closeExpenseEdit();
  return true;
};

export const deleteExpenseAndRefresh = (
  params: ExpenseRefreshArgs & {
    currentMonth: string;
    expenseId: string;
    message: string;
    deleteExpense: (monthKey: string, expenseId: string) => void;
    /** 元に戻したときに呼ぶ。月を移していることがあるので、呼ばれた時点の月を読み直す */
    onRestored: () => void;
  },
): void => {
  const { currentMonth, expenseId, message, deleteExpense } = params;

  deleteWithUndo({
    key: STORAGE_KEY_BUDGET,
    message,
    remove: () => deleteExpense(currentMonth, expenseId),
    onRestored: params.onRestored,
  });
  refreshExpenses(params);
};
