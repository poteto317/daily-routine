import { useBudgetIncomeItemManagementFormState } from "./useBudgetIncomeItemManagementFormState";
import { useBudgetIncomeItemManagementDataState } from "./useBudgetIncomeItemManagementDataState";
import { useBudgetItemEditing } from "./useBudgetItemEditing";

export const useBudgetIncomeItemManagementPageState = () => {
  const form = useBudgetIncomeItemManagementFormState();
  const data = useBudgetIncomeItemManagementDataState({
    nameInput: form.nameInput,
    amountInput: form.amountInput,
    closeForm: form.closeForm,
  });
  const editing = useBudgetItemEditing(form, data);
  return {
    ...form,
    ...editing,
    items: data.items,
    handleCreate: data.handleCreate,
    handleDelete: data.handleDelete,
  };
};
