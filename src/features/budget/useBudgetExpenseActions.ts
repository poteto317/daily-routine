import { useEffect, useRef } from "react";
import type { Expense } from "@/types/routine";
import type { EditingExpense, ExpenseFormDraft } from "./expenseFormModels";
import { getMonthlyExpenses } from "./storage";
import { toMonthKey } from "./utils/date";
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

  // 削除した後に月を移してから元に戻しても、今見ている月の一覧を出す
  const currentDateRef = useRef(currentDate);
  useEffect(() => {
    currentDateRef.current = currentDate;
  }, [currentDate]);

  const handleDeleteExpense = (expenseId: string) =>
    createExpenseDeleteHandler({
      currentMonth,
      currentDate,
      setExpenses,
      onRestored: () =>
        setExpenses(getMonthlyExpenses(toMonthKey(currentDateRef.current))),
    })(expenseId);

  return {
    handleAddExpense,
    handleUpdateExpense,
    handleDeleteExpense,
  };
};
