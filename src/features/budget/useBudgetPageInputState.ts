import { useCallback, useState } from "react";
import {
  type ExpenseFormDraft,
  patchExpenseFormDraft,
} from "./expenseFormModels";

type UseBudgetPageInputStateParams = {
  initialDraft: ExpenseFormDraft;
};

export const useBudgetPageInputState = ({
  initialDraft,
}: UseBudgetPageInputStateParams) => {
  const [expenseDraft, setExpenseDraft] =
    useState<ExpenseFormDraft>(initialDraft);

  const patchExpenseDraft = useCallback((patch: Partial<ExpenseFormDraft>) => {
    setExpenseDraft((prev) => patchExpenseFormDraft(prev, patch));
  }, []);

  return {
    expenseDraft,
    patchExpenseDraft,
  };
};
