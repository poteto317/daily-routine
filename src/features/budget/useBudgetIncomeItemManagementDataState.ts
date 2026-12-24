import { usePersistedList } from "@/hooks/usePersistedList";
import {
  createBudgetItemHandlers,
  type BudgetItemInputs,
} from "./budgetItemHandlers";

import { getBudgetIncomeItems, saveBudgetIncomeItems } from "./storage";
import {
  createBudgetIncomeItemAndPersist,
  deleteBudgetIncomeItemAndPersist,
  updateBudgetIncomeItemAndPersist,
} from "./budgetIncomeItemCrudPersistActions";

export const useBudgetIncomeItemManagementDataState = (
  inputs: BudgetItemInputs,
) => {
  const list = usePersistedList(getBudgetIncomeItems, saveBudgetIncomeItems);
  const handlers = createBudgetItemHandlers(inputs, list, {
    create: createBudgetIncomeItemAndPersist,
    update: updateBudgetIncomeItemAndPersist,
    remove: deleteBudgetIncomeItemAndPersist,
  });
  return { items: list.items, reloadItems: list.reloadItems, ...handlers };
};
