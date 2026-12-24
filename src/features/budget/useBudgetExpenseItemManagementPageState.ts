import { useBudgetExpenseItemManagementFormState } from "./useBudgetExpenseItemManagementFormState";
import { useBudgetExpenseItemManagementDataState } from "./useBudgetExpenseItemManagementDataState";
import { groupBudgetExpenseItemsByKind } from "./budgetExpenseItemKindGroups";
import { useBudgetItemEditing } from "./useBudgetItemEditing";

export const useBudgetExpenseItemManagementPageState = () => {
  const form = useBudgetExpenseItemManagementFormState();
  const data = useBudgetExpenseItemManagementDataState({
    nameInput: form.nameInput,
    amountInput: form.amountInput,
    closeForm: form.closeForm,
    kindInput: form.kindInput,
  });
  const editing = useBudgetItemEditing(form, data);
  return {
    ...form,
    ...editing,
    items: data.items,
    handleCreate: data.handleCreate,
    handleDelete: data.handleDelete,
    toggleItemKind: data.toggleItemKind,
    ...groupBudgetExpenseItemsByKind(data.items),
  };
};
