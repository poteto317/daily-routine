import { usePersistedList } from "@/hooks/usePersistedList";
import {
  createBudgetItemHandlers,
  type BudgetItemInputs,
} from "./budgetItemHandlers";
import type { BudgetExpenseItemKind } from "@/types/routine";
import { getBudgetExpenseItems, saveBudgetExpenseItems } from "./storage";
import { STORAGE_KEY_BUDGET_EXPENSE_ITEMS } from "./storageKeys";
import {
  createBudgetExpenseItemAndPersist,
  deleteBudgetExpenseItemAndPersist,
  updateBudgetExpenseItemAndPersist,
  updateBudgetExpenseItemKindAndPersist,
} from "./budgetExpenseItemCrudPersistActions";

export const useBudgetExpenseItemManagementDataState = (
  inputs: BudgetItemInputs & { kindInput: BudgetExpenseItemKind },
) => {
  const list = usePersistedList(getBudgetExpenseItems, saveBudgetExpenseItems);
  const handlers = createBudgetItemHandlers(
    inputs,
    list,
    STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
    {
      create: (params) =>
        createBudgetExpenseItemAndPersist({
          ...params,
          kind: inputs.kindInput,
        }),
      update: updateBudgetExpenseItemAndPersist,
      remove: deleteBudgetExpenseItemAndPersist,
    },
  );
  const { items, persist } = list;
  const handleUpdateKind = (itemId: string, kind: BudgetExpenseItemKind) => {
    updateBudgetExpenseItemKindAndPersist({ items, itemId, kind, persist });
  };

  /** 指定した項目の分類（固定費/変動費）を反転させる。 */
  const toggleItemKind = (itemId: string) => {
    const currentItem = items.find((item) => item.id === itemId);
    if (!currentItem) return;

    handleUpdateKind(
      itemId,
      currentItem.kind === "fixed" ? "variable" : "fixed",
    );
  };

  return {
    items: list.items,
    reloadItems: list.reloadItems,
    ...handlers,
    handleUpdateKind,
    toggleItemKind,
  };
};
