import { usePersistedList } from "@/hooks/usePersistedList";
import type { BudgetCategory } from "@/types/routine";
import { getBudgetCategories, saveBudgetCategories } from "./storage";
import { STORAGE_KEY_BUDGET_CATEGORIES } from "./storageKeys";
import {
  createBudgetCategoryAndPersist,
  deleteBudgetCategoryAndPersist,
  renameBudgetCategoryAndPersist,
} from "./budgetCategoryCrudPersistActions";
import texts from "./locales/ja.json";

type UseBudgetCategoryManagementDataStateParams = {
  nameInput: string;
  closeForm: () => void;
};

/** カテゴリ一覧のstateと作成・名前変更・削除ハンドラをまとめて提供する。 */
export const useBudgetCategoryManagementDataState = ({
  nameInput,
  closeForm,
}: UseBudgetCategoryManagementDataStateParams) => {
  const {
    items: categories,
    persist,
    reloadItems,
  } = usePersistedList(getBudgetCategories, saveBudgetCategories);

  const handleCreate = () => {
    const nextCategories = createBudgetCategoryAndPersist({
      categories,
      nameInput,
      persist,
    });

    if (!nextCategories) return;
    closeForm();
  };

  const handleRename = (categoryId: string, name: string) => {
    renameBudgetCategoryAndPersist({ categories, categoryId, name, persist });
  };

  const handleDelete = (category: BudgetCategory) => {
    deleteBudgetCategoryAndPersist({
      categories,
      category,
      storageKey: STORAGE_KEY_BUDGET_CATEGORIES,
      message: texts.categoryManagement.deletedTemplate.replace(
        "{name}",
        () => category.name,
      ),
      persist,
      onRestored: reloadItems,
    });
  };

  return {
    categories,
    handleCreate,
    handleRename,
    handleDelete,
  };
};
