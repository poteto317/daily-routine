import type { BudgetIncomeItem } from "@/types/routine";
import {
  addBudgetIncomeItem,
  removeBudgetIncomeItem,
  updateBudgetIncomeItem,
} from "./budgetIncomeItemMutations";
import {
  type CreateItemParams,
  type UpdateItemParams,
  type DeleteItemParams,
  updateItemAndPersist,
  deleteItemAndPersist,
} from "./budgetItemPersistence";
import { persistIfChanged } from "@/lib/categoryPersistence";

export const createBudgetIncomeItemAndPersist = (
  params: CreateItemParams<BudgetIncomeItem>,
): BudgetIncomeItem[] | null => {
  const { items, nameInput, amount, persist } = params;
  const nextItems = addBudgetIncomeItem(items, nameInput, amount);

  return persistIfChanged(items, nextItems, persist);
};

export const updateBudgetIncomeItemAndPersist = (
  params: UpdateItemParams<BudgetIncomeItem>,
): BudgetIncomeItem[] | null =>
  updateItemAndPersist(params, updateBudgetIncomeItem);

export const deleteBudgetIncomeItemAndPersist = (
  params: DeleteItemParams<BudgetIncomeItem>,
): BudgetIncomeItem[] | null =>
  deleteItemAndPersist(params, removeBudgetIncomeItem);
