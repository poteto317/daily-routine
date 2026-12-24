import { useBudgetCategoryManagementFormState } from "./useBudgetCategoryManagementFormState";
import { useBudgetCategoryManagementDataState } from "./useBudgetCategoryManagementDataState";
import { useCategoryManagementEditing } from "@/hooks/useCategoryManagementEditing";

export const useBudgetCategoryManagementPageState = () => {
  const form = useBudgetCategoryManagementFormState();
  const data = useBudgetCategoryManagementDataState({
    nameInput: form.nameInput,
    closeForm: form.closeForm,
  });
  const editing = useCategoryManagementEditing(form, data.handleRename);
  return {
    ...form,
    ...editing,
    categories: data.categories,
    handleCreate: data.handleCreate,
    handleDelete: data.handleDelete,
  };
};
