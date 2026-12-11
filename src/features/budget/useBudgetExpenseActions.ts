import type { Expense } from "@/types/routine";
import type { EditingExpense, ExpenseFormDraft } from "./expenseFormModels";
import { createBudgetExpenseActionsResult } from "./budgetExpenseActionsResult";
import {
  createExpenseAddHandler,
  createExpenseDeleteHandler,
  createExpenseUpdateHandler,
} from "./budgetPageStateActions";

type UseBudgetExpenseActionsParams = {
  currentMonth: string;
  currentDate: Date;
  expenseDraft: ExpenseFormDraft;
  expenseDate: string;
  editingExpense: EditingExpense;
  setExpenses: (value: Expense[]) => void;
  closeExpenseForm: () => void;
  closeExpenseEdit: () => void;
};

export const useBudgetExpenseActions = ({
  currentMonth,
  currentDate,
  expenseDraft,
  expenseDate,
  editingExpense,
  setExpenses,
  closeExpenseForm,
  closeExpenseEdit,
}: UseBudgetExpenseActionsParams) => {
  const handleAddExpense = createExpenseAddHandler({
    expenseDraft,
    expenseDate,
    currentDate,
    setExpenses,
    closeExpenseForm,
  });

  const handleUpdateExpense = createExpenseUpdateHandler({
    currentMonth,
    editingExpense,
    currentDate,
    setExpenses,
    closeExpenseEdit,
  });

  const handleDeleteExpense = createExpenseDeleteHandler({
    currentMonth,
    currentDate,
    setExpenses,
  });

  return createBudgetExpenseActionsResult({
    handleAddExpense,
    handleUpdateExpense,
    handleDeleteExpense,
  });
};
