import { useTodoCategoryManagementFormState } from "./useTodoCategoryManagementFormState";
import { useTodoCategoryManagementDataState } from "./useTodoCategoryManagementDataState";
import { useCategoryManagementEditing } from "@/hooks/useCategoryManagementEditing";
import { useTodoCategoryDragAndDrop } from "./useTodoCategoryDragAndDrop";
import { useColorPickerController } from "./useColorPickerController";

export const useTodoCategoryManagementPageState = () => {
  const form = useTodoCategoryManagementFormState();
  const data = useTodoCategoryManagementDataState({
    nameInput: form.nameInput,
    closeForm: form.closeForm,
    colorInput: form.colorInput,
  });
  const dnd = useTodoCategoryDragAndDrop({
    categories: data.categories,
    onReorderCategories: data.handleReorderCategories,
  });
  const editing = useCategoryManagementEditing(form, data.handleRename);
  // 各カテゴリ行の色編集ポップオーバーの開閉状態管理は、Todo詳細画面の
  // アイテム色ピッカーと同じ useColorPickerController を再利用する
  // （排他制御・外側クリック/Escでの自動クローズを流用するため）。
  // 一括ピッカー相当の機能はこの画面では使わない。
  const {
    colorPickerItemId: colorEditingCategoryId,
    toggleItemColorPicker: toggleCategoryColorPicker,
    closeItemColorPicker: closeCategoryColorPicker,
  } = useColorPickerController();

  return {
    ...form,
    ...editing,
    categories: data.categories,
    handleCreate: data.handleCreate,
    handleDelete: data.handleDelete,
    handleUpdateColor: data.handleUpdateColor,
    colorEditingCategoryId,
    toggleCategoryColorPicker,
    closeCategoryColorPicker,
    dnd,
  };
};
