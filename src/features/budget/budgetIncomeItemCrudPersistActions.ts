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
  persistAddedItem,
  updateItemAndPersist,
  deleteItemAndPersist,
} from "./budgetItemPersistence";

export type { ConfirmDelete } from "./budgetItemPersistence";

export const createBudgetIncomeItemAndPersist = (
  params: CreateItemParams<BudgetIncomeItem>,
): BudgetIncomeItem[] | null => {
  const { items, nameInput, amount } = params;
  const nextItems = addBudgetIncomeItem(items, nameInput, amount);

  return persistAddedItem(params, nextItems);
};

export const updateBudgetIncomeItemAndPersist = (
  params: UpdateItemParams<BudgetIncomeItem>,
): BudgetIncomeItem[] | null =>
  updateItemAndPersist(params, updateBudgetIncomeItem);

export const deleteBudgetIncomeItemAndPersist = (
  params: DeleteItemParams<BudgetIncomeItem>,
): BudgetIncomeItem[] | null =>
  deleteItemAndPersist(params, removeBudgetIncomeItem);
