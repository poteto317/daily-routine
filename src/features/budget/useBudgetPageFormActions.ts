import type { Dispatch, SetStateAction } from "react";
import type { ExpenseFormDraft } from "./expenseFormModels";
import {
  createExpenseFormCloseHandler,
  createExpenseFormOpenHandler,
} from "./budgetPageStateActions";

type UseBudgetPageFormActionsArgs = {
  setShowExpenseForm: Dispatch<SetStateAction<boolean>>;
  patchExpenseDraft: (patch: Partial<ExpenseFormDraft>) => void;
};

export const useBudgetPageFormActions = ({
  setShowExpenseForm,
  patchExpenseDraft,
}: UseBudgetPageFormActionsArgs) => {
  return {
    closeExpenseForm: createExpenseFormCloseHandler({
      setShowExpenseForm,
      patchExpenseDraft,
    }),
    openExpenseForm: createExpenseFormOpenHandler({ setShowExpenseForm }),
  };
};
