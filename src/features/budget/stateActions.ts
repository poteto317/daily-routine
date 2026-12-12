import type { Expense } from "@/types/routine";
import {
  EMPTY_EXPENSE_DRAFT,
  expenseDraftFromEditing,
  type EditingExpense,
  type ExpenseFormDraft,
} from "./expenseFormModels";
import type { MonthStateSnapshot } from "./budgetPageStateHelpers";
import type { ExpensePayload } from "./budgetPageStateLogic";

type SetValue<T> = (value: T) => void;

export const applyMonthSnapshot = (params: {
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

export const addExpenseFromInput = (params: {
  draft: ExpenseFormDraft;
  expenseDate: string;
  todayKey: string;
  buildPayload: (params: {
    draft: ExpenseFormDraft;
    expenseDate: string;
    todayKey: string;
  }) => ExpensePayload | null;
  saveExpense: (date: string, amount: number, categoryId?: string) => void;
  currentDate: Date;
  getSnapshot: (date: Date) => MonthStateSnapshot;
  setExpenses: SetValue<Expense[]>;
  closeExpenseForm: () => void;
}): boolean => {
  const {
    draft,
    expenseDate,
    todayKey,
    buildPayload,
    saveExpense,
    currentDate,
    getSnapshot,
    setExpenses,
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
  setExpenses(getSnapshot(currentDate).expenses);
  closeExpenseForm();
  return true;
};

export const updateExpenseFromInput = (params: {
  currentMonth: string;
  editingExpense: EditingExpense;
  todayKey: string;
  buildPayload: (params: {
    draft: ExpenseFormDraft;
    expenseDate: string;
    todayKey: string;
  }) => ExpensePayload | null;
  saveExpense: (
    monthKey: string,
    expenseId: string,
    updates: {
      date: string;
      amount: number;
      categoryId?: string;
    },
  ) => void;
  currentDate: Date;
  getSnapshot: (date: Date) => MonthStateSnapshot;
  setExpenses: SetValue<Expense[]>;
  closeExpenseEdit: () => void;
}): boolean => {
  const {
    currentMonth,
    editingExpense,
    todayKey,
    buildPayload,
    saveExpense,
    currentDate,
    getSnapshot,
    setExpenses,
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
  setExpenses(getSnapshot(currentDate).expenses);
  closeExpenseEdit();
  return true;
};

export const deleteExpenseAndRefresh = (params: {
  currentMonth: string;
  expenseId: string;
  deleteExpense: (monthKey: string, expenseId: string) => void;
  currentDate: Date;
  getSnapshot: (date: Date) => MonthStateSnapshot;
  setExpenses: SetValue<Expense[]>;
}): void => {
  const {
    currentMonth,
    expenseId,
    deleteExpense,
    currentDate,
    getSnapshot,
    setExpenses,
  } = params;

  deleteExpense(currentMonth, expenseId);
  setExpenses(getSnapshot(currentDate).expenses);
};
