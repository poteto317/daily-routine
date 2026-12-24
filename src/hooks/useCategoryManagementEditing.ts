import { useCategoryNameEditing } from "./useCategoryNameEditing";
import { useFormOpenAutoFocus } from "./useFormOpenAutoFocus";
import type { useNameFormState } from "./useNameFormState";

export const useCategoryManagementEditing = (
  {
    inputRef,
    showForm,
  }: Pick<ReturnType<typeof useNameFormState>, "inputRef" | "showForm">,
  handleRename: (categoryId: string, name: string) => void,
) => {
  const editing = useCategoryNameEditing({ handleRename });
  useFormOpenAutoFocus({ inputRef, showForm });
  return editing;
};
