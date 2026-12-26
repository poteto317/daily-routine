import type { BudgetExpenseItem, BudgetExpenseItemKind } from "@/types/routine";
import {
  addBudgetExpenseItem,
  removeBudgetExpenseItem,
  updateBudgetExpenseItem,
  updateBudgetExpenseItemKind,
} from "./budgetExpenseItemMutations";
import {
  type CreateItemParams,
  type UpdateItemParams,
  type DeleteItemParams,
  updateItemAndPersist,
  deleteItemAndPersist,
} from "./budgetItemPersistence";
import { persistIfChanged } from "@/lib/categoryPersistence";

type PersistBudgetExpenseItems = (items: BudgetExpenseItem[]) => void;

export const createBudgetExpenseItemAndPersist = (
  params: CreateItemParams<BudgetExpenseItem> & { kind: BudgetExpenseItemKind },
): BudgetExpenseItem[] | null => {
  const { items, nameInput, amount, kind, persist } = params;
  const nextItems = addBudgetExpenseItem(items, nameInput, amount, kind);

  return persistIfChanged(items, nextItems, persist);
};

export const updateBudgetExpenseItemAndPersist = (
  params: UpdateItemParams<BudgetExpenseItem>,
): BudgetExpenseItem[] | null =>
  updateItemAndPersist(params, updateBudgetExpenseItem);

export const updateBudgetExpenseItemKindAndPersist = (params: {
  items: BudgetExpenseItem[];
  itemId: string;
  kind: BudgetExpenseItemKind;
  persist: PersistBudgetExpenseItems;
}): BudgetExpenseItem[] | null => {
  const { items, itemId, kind, persist } = params;
  const currentItem = items.find((item) => item.id === itemId);
  if (!currentItem || currentItem.kind === kind) {
    return null;
  }

  const nextItems = updateBudgetExpenseItemKind(items, itemId, kind);
  persist(nextItems);
  return nextItems;
};

export const deleteBudgetExpenseItemAndPersist = (
  params: DeleteItemParams<BudgetExpenseItem>,
): BudgetExpenseItem[] | null =>
  deleteItemAndPersist(params, removeBudgetExpenseItem);
