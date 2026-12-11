import type { EditingExpense, ExpenseFormDraft } from "./expenseFormModels";

type CreateBudgetPageInputHandlersParams = {
  patchExpenseDraft: (patch: Partial<ExpenseFormDraft>) => void;
  setExpenseDate: (value: string) => void;
  patchEditingExpense: (patch: Partial<EditingExpense>) => void;
};

export const createBudgetPageInputHandlers = ({
  patchExpenseDraft,
  setExpenseDate,
  patchEditingExpense,
}: CreateBudgetPageInputHandlersParams) => {
  return {
    handleExpenseAmountChange: (value: string) =>
      patchExpenseDraft({ amount: value }),
    handleExpenseDateChange: (value: string) => setExpenseDate(value),
    handleExpenseCategoryIdChange: (value: string) =>
      patchExpenseDraft({ categoryId: value }),
    handleEditExpenseAmountChange: (value: string) =>
      patchEditingExpense({ amount: value }),
    handleEditExpenseDateChange: (value: string) =>
      patchEditingExpense({ date: value }),
    handleEditExpenseCategoryIdChange: (value: string) =>
      patchEditingExpense({ categoryId: value }),
  };
};
