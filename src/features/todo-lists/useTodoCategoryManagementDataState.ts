import { usePersistedList } from "@/hooks/usePersistedList";
import type { TodoCategory } from "./types";
import type { TodoItemBgColorValue } from "./todoItemBgColor";
import { getTodoCategories, saveTodoCategories } from "./storage";
import { STORAGE_KEY_TODO_CATEGORIES } from "./storageKeys";
import {
  createTodoCategoryAndPersist,
  deleteTodoCategoryAndPersist,
  renameTodoCategoryAndPersist,
  reorderTodoCategoriesAndPersist,
  updateTodoCategoryColorAndPersist,
} from "./todoCategoryCrudPersistActions";
import texts from "./locales/ja.json";

type UseTodoCategoryManagementDataStateParams = {
  nameInput: string;
  colorInput: TodoItemBgColorValue | undefined;
  closeForm: () => void;
};

/** カテゴリ一覧のstateと作成・名前変更・色変更・削除ハンドラをまとめて提供する。 */
export const useTodoCategoryManagementDataState = ({
  nameInput,
  colorInput,
  closeForm,
}: UseTodoCategoryManagementDataStateParams) => {
  const {
    items: categories,
    persist,
    reloadItems,
  } = usePersistedList(getTodoCategories, saveTodoCategories);

  const handleCreate = () => {
    const nextCategories = createTodoCategoryAndPersist({
      categories,
      nameInput,
      color: colorInput,
      persist,
    });

    if (!nextCategories) return;
    closeForm();
  };

  const handleRename = (categoryId: string, name: string) => {
    renameTodoCategoryAndPersist({ categories, categoryId, name, persist });
  };

  const handleUpdateColor = (
    categoryId: string,
    color: TodoItemBgColorValue | undefined,
  ) => {
    updateTodoCategoryColorAndPersist({
      categories,
      categoryId,
      color,
      persist,
    });
  };

  const handleDelete = (category: TodoCategory) => {
    deleteTodoCategoryAndPersist({
      categories,
      category,
      storageKey: STORAGE_KEY_TODO_CATEGORIES,
      message: texts.categoryManagement.deletedTemplate.replace(
        "{name}",
        () => category.name,
      ),
      persist,
      onRestored: reloadItems,
    });
  };

  const handleReorderCategories = (fromIndex: number, toIndex: number) => {
    reorderTodoCategoriesAndPersist({
      categories,
      fromIndex,
      toIndex,
      persist,
    });
  };

  return {
    categories,
    handleCreate,
    handleRename,
    handleUpdateColor,
    handleDelete,
    handleReorderCategories,
  };
};
