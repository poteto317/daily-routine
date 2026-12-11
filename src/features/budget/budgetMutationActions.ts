import type { Expense } from "@/types/routine";
import type { EditingExpense, ExpenseFormDraft } from "./expenseFormModels";
import { getMonthStateSnapshot } from "./budgetPageStateHelpers";
import { buildExpensePayload } from "./budgetPageStateLogic";
import {
  addExpenseFromInput,
  deleteExpenseAndRefresh,
  updateExpenseFromInput,
} from "./stateActions";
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
    addExpenseFromInput({
      draft: expenseDraft,
      expenseDate,
      buildPayload: buildExpensePayload,
      saveExpense: addExpense,
      currentDate,
      getSnapshot: getMonthStateSnapshot,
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

    updateExpenseFromInput({
      currentMonth,
      editingExpense,
      buildPayload: buildExpensePayload,
      saveExpense: updateExpense,
      currentDate,
      getSnapshot: getMonthStateSnapshot,
      setExpenses,
      closeExpenseEdit,
    });
  };
};

export const createExpenseDeleteHandler = (params: {
  currentMonth: string;
  currentDate: Date;
  setExpenses: SetValue<Expense[]>;
}) => {
  const { currentMonth, currentDate, setExpenses } = params;

  return (expenseId: string) => {
    deleteExpenseAndRefresh({
      currentMonth,
      expenseId,
      deleteExpense,
      currentDate,
      getSnapshot: getMonthStateSnapshot,
      setExpenses,
    });
  };
};
