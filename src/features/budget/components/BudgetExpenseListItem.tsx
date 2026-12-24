import type { BudgetCategory, Expense } from "@/types/routine";
import type { EditingExpense } from "../expenseFormModels";
import { BudgetExpenseEditForm } from "./BudgetExpenseEditForm";
import { BudgetExpenseRow } from "./BudgetExpenseRow";

export type BudgetExpenseListItemProps = {
  expense: Expense;
  category: BudgetCategory | undefined;
  categories: BudgetCategory[];
  editingExpense: EditingExpense;
  onStartEdit: (expense: Expense) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onEditDateChange: (value: string) => void;
  onEditAmountChange: (value: string) => void;
  onEditCategoryIdChange: (value: string) => void;
  onDelete: (expenseId: string) => void;
};

/** 支出一覧の1行。編集中かどうかで、編集フォームと表示行を切り替えるだけ。 */
export const BudgetExpenseListItem = ({
  expense,
  category,
  categories,
  editingExpense,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onEditDateChange,
  onEditAmountChange,
  onEditCategoryIdChange,
  onDelete,
}: BudgetExpenseListItemProps) =>
  editingExpense.id === expense.id ? (
    <BudgetExpenseEditForm
      categories={categories}
      editingExpense={editingExpense}
      onCancelEdit={onCancelEdit}
      onSaveEdit={onSaveEdit}
      onEditDateChange={onEditDateChange}
      onEditAmountChange={onEditAmountChange}
      onEditCategoryIdChange={onEditCategoryIdChange}
    />
  ) : (
    <BudgetExpenseRow
      expense={expense}
      category={category}
      onStartEdit={onStartEdit}
      onDelete={onDelete}
    />
  );
