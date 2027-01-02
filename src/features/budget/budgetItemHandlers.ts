import { parsePositiveAmount } from "./budgetPageStateHelpers";
import type { BudgetItem } from "./budgetItemMutations";
import type {
  ItemState,
  CreateItemParams,
  UpdateItemParams,
  DeleteItemParams,
} from "./budgetItemPersistence";
import texts from "./locales/ja.json";

export type BudgetItemInputs = {
  nameInput: string;
  amountInput: string;
  closeForm: () => void;
};

export const createBudgetItemHandlers = <T extends BudgetItem>(
  { nameInput, amountInput, closeForm }: BudgetItemInputs,
  { items, persist, reloadItems }: ItemState<T> & { reloadItems: () => void },
  storageKey: string,
  actions: {
    create: (params: CreateItemParams<T>) => T[] | null;
    update: (params: UpdateItemParams<T>) => T[] | null;
    remove: (params: DeleteItemParams<T>) => T[];
  },
) => {
  const handleCreate = () => {
    const amount = parsePositiveAmount(amountInput);
    if (amount === null) return;
    if (actions.create({ items, nameInput, amount, persist })) closeForm();
  };
  const handleUpdateItem = (itemId: string, name: string, amount: number) => {
    actions.update({ items, itemId, name, amount, persist });
  };
  const handleDelete = (item: T) => {
    actions.remove({
      items,
      item,
      storageKey,
      message: texts.allowanceSettings.deletedTemplate.replace(
        "{name}",
        () => item.name,
      ),
      persist,
      onRestored: reloadItems,
    });
  };
  return { handleCreate, handleUpdateItem, handleDelete };
};
