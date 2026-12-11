import type { Expense } from "@/types/routine";

export type ExpenseFormDraft = {
  amount: string;
  categoryId: string;
};

export type EditingExpense = {
  id: string | null;
  amount: string;
  date: string;
  categoryId: string;
};

export const EMPTY_EXPENSE_DRAFT: ExpenseFormDraft = {
  amount: "",
  categoryId: "",
};

export const patchExpenseFormDraft = (
  prev: ExpenseFormDraft,
  patch: Partial<ExpenseFormDraft>,
): ExpenseFormDraft => {
  const next: ExpenseFormDraft = { ...prev };
  (Object.keys(patch) as (keyof ExpenseFormDraft)[]).forEach((key) => {
    const value = patch[key];
    if (value !== undefined) {
      next[key] = value;
    }
  });
  return next;
};

/** 編集中の amount / categoryId を追加フォームと同じ draft 形にする。date は含めない。 */
export const expenseDraftFromEditing = (
  editing: EditingExpense,
): ExpenseFormDraft => ({
  amount: editing.amount,
  categoryId: editing.categoryId,
});

export const EMPTY_EDITING_EXPENSE: EditingExpense = {
  id: null,
  amount: "",
  date: "",
  categoryId: "",
};

export const startEditingExpense = (expense: Expense): EditingExpense => ({
  id: expense.id,
  amount: String(expense.amount),
  date: expense.date,
  categoryId: expense.categoryId ?? "",
});

export const patchEditingExpense = (
  prev: EditingExpense,
  patch: Partial<EditingExpense>,
): EditingExpense => {
  const next: EditingExpense = { ...prev };
  if (patch.id !== undefined) next.id = patch.id;
  if (patch.amount !== undefined) next.amount = patch.amount;
  if (patch.date !== undefined) next.date = patch.date;
  if (patch.categoryId !== undefined) next.categoryId = patch.categoryId;
  return next;
};

export const cancelEditingExpense = (prev: EditingExpense): EditingExpense => ({
  ...prev,
  id: null,
});
