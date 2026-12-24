import { useFormOpenAutoFocus } from "@/hooks/useFormOpenAutoFocus";
import { normalizeCategoryName } from "@/lib/normalizeCategoryName";
import { parsePositiveAmount } from "./budgetPageStateHelpers";
import { useBudgetItemEditState } from "./useBudgetItemEditState";
import type { useBudgetItemFormState } from "./useBudgetItemFormState";

export const useBudgetItemEditing = (
  {
    inputRef,
    showForm,
    closeForm,
  }: Pick<
    ReturnType<typeof useBudgetItemFormState>,
    "inputRef" | "showForm" | "closeForm"
  >,
  {
    handleUpdateItem,
    reloadItems: reloadDataItems,
  }: {
    handleUpdateItem: (itemId: string, name: string, amount: number) => void;
    reloadItems: () => void;
  },
) => {
  const edit = useBudgetItemEditState();
  const commitEditItem = () => {
    if (!edit.editingItemId) return;
    const name = normalizeCategoryName(edit.editingItemName);
    const amount = parsePositiveAmount(edit.editingItemAmount);
    // 入力を修正できるよう、どちらかが無効な場合は編集を続ける。
    if (name === null || amount === null) return;
    handleUpdateItem(edit.editingItemId, name, amount);
    edit.cancelEditItem();
  };
  const reloadItems = () => {
    reloadDataItems();
    closeForm();
    edit.cancelEditItem();
  };
  useFormOpenAutoFocus({ inputRef, showForm });
  return { ...edit, commitEditItem, reloadItems };
};
