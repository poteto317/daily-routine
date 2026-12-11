import { useCallback, useState } from "react";
import type { Expense } from "@/types/routine";
import {
  cancelEditingExpense,
  EMPTY_EDITING_EXPENSE,
  type EditingExpense,
  patchEditingExpense,
  startEditingExpense,
} from "./expenseFormModels";

/** 支出一覧のインライン編集状態を editingExpense 1 つにまとめて返す。 */
export const useBudgetExpenseEditState = () => {
  const [editingExpense, setEditingExpense] = useState<EditingExpense>(
    EMPTY_EDITING_EXPENSE,
  );

  const startEditExpense = useCallback((expense: Expense) => {
    setEditingExpense(() => startEditingExpense(expense));
  }, []);

  const patchEditing = useCallback((patch: Partial<EditingExpense>) => {
    setEditingExpense((prev) => patchEditingExpense(prev, patch));
  }, []);

  const cancelEditExpense = useCallback(() => {
    setEditingExpense((prev) => cancelEditingExpense(prev));
  }, []);

  return {
    editingExpense,
    startEditExpense,
    patchEditingExpense: patchEditing,
    cancelEditExpense,
  };
};
