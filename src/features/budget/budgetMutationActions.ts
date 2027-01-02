import { getTodayString } from "@/lib/storage/core";
import type { Expense } from "@/types/routine";
import type { EditingExpense, ExpenseFormDraft } from "./expenseFormModels";
import { getMonthStateSnapshot } from "./budgetPageStateHelpers";
import { buildExpensePayload } from "./budgetPageStateLogic";
import {
  addExpenseFromInput,
  deleteExpenseAndRefresh,
  updateExpenseFromInput,
} from "./stateActions";
import texts from "./locales/ja.json";
import { addExpense, deleteExpense, updateExpense } from "./storage";

type SetValue<T> = (value: T) => void;

export const createExpenseAddHandler = (params: {
  expenseDraft: ExpenseFormDraft;
  expenseDate: string;
  currentDate: Date;
  setExpenses: SetValue<Expense[]>;
  closeExpenseForm: () => void;
}) => {
  const {
    expenseDraft,
    expenseDate,
    currentDate,
    setExpenses,
    closeExpenseForm,
  } = params;

  return () => {
    const todayKey = getTodayString();
    addExpenseFromInput({
      draft: expenseDraft,
      expenseDate,
      todayKey,
      buildPayload: buildExpensePayload,
      saveExpense: addExpense,
      currentDate,
      getSnapshot: (date) => getMonthStateSnapshot(date, todayKey),
      setExpenses,
      closeExpenseForm,
    });
  };
};

export const createExpenseUpdateHandler = (params: {
  currentMonth: string;
  editingExpense: EditingExpense;
  currentDate: Date;
  setExpenses: SetValue<Expense[]>;
  closeExpenseEdit: () => void;
}) => {
  const {
    currentMonth,
    editingExpense,
    currentDate,
    setExpenses,
    closeExpenseEdit,
  } = params;

  return () => {
    if (!editingExpense.id) {
      return;
    }

    const todayKey = getTodayString();
    updateExpenseFromInput({
      currentMonth,
      editingExpense,
      todayKey,
      buildPayload: buildExpensePayload,
      saveExpense: updateExpense,
      currentDate,
      getSnapshot: (date) => getMonthStateSnapshot(date, todayKey),
      setExpenses,
      closeExpenseEdit,
    });
  };
};

export const createExpenseDeleteHandler = (params: {
  currentMonth: string;
  currentDate: Date;
  setExpenses: SetValue<Expense[]>;
  onRestored: () => void;
}) => {
  const { currentMonth, currentDate, setExpenses, onRestored } = params;

  return (expenseId: string) => {
    const todayKey = getTodayString();
    deleteExpenseAndRefresh({
      currentMonth,
      expenseId,
      message: texts.page.expenseDeleted,
      deleteExpense,
      onRestored,
      currentDate,
      getSnapshot: (date) => getMonthStateSnapshot(date, todayKey),
      setExpenses,
    });
  };
};
