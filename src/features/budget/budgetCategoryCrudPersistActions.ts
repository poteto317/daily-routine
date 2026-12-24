import type { BudgetCategory } from "@/types/routine";
import {
  addBudgetCategory,
  removeBudgetCategory,
  renameBudgetCategory,
} from "./budgetCategoryMutations";
import {
  type RenameCategoryParams,
  type DeleteCategoryParams,
  persistIfChanged,
  renameCategoryAndPersist,
  deleteCategoryAndPersist,
} from "@/lib/categoryPersistence";

type PersistBudgetCategories = (categories: BudgetCategory[]) => void;
export type { ConfirmDelete } from "@/lib/categoryPersistence";

export const createBudgetCategoryAndPersist = (params: {
  categories: BudgetCategory[];
  nameInput: string;
  persist: PersistBudgetCategories;
}): BudgetCategory[] | null => {
  const { categories, nameInput, persist } = params;
  const nextCategories = addBudgetCategory(categories, nameInput);

  return persistIfChanged(categories, nextCategories, persist);
};

export const renameBudgetCategoryAndPersist = (
  params: RenameCategoryParams<BudgetCategory>,
): BudgetCategory[] | null =>
  renameCategoryAndPersist(params, renameBudgetCategory);

export const deleteBudgetCategoryAndPersist = (
  params: DeleteCategoryParams<BudgetCategory>,
): BudgetCategory[] | null =>
  deleteCategoryAndPersist(params, removeBudgetCategory);
