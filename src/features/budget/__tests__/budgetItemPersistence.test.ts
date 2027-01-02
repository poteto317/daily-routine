import { setStorageItem } from "@/lib/storage/core";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { deleteBudgetExpenseItemAndPersist } from "../budgetExpenseItemCrudPersistActions";
import { deleteBudgetIncomeItemAndPersist } from "../budgetIncomeItemCrudPersistActions";
import {
  STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
  STORAGE_KEY_BUDGET_INCOME_ITEMS,
} from "../storageKeys";
import type { BudgetItem } from "../budgetItemMutations";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
});

it.each([
  {
    name: "支出項目",
    remove: deleteBudgetExpenseItemAndPersist,
    storageKey: STORAGE_KEY_BUDGET_EXPENSE_ITEMS,
  },
  {
    name: "収入項目",
    remove: deleteBudgetIncomeItemAndPersist,
    storageKey: STORAGE_KEY_BUDGET_INCOME_ITEMS,
  },
])(
  "削除対象がなくても一度だけ新しい配列を保存し、「元に戻す」は出さない: $name",
  ({ remove, storageKey }) => {
    const item = {
      id: "gone",
      name: "旧項目",
      amount: 1,
      kind: "fixed" as const,
      createdAt: "2026-01-01T00:00:00Z",
    };
    const items = [{ ...item, id: "other" }];
    setStorageItem(storageKey, items);
    const persist = jest.fn((next: BudgetItem[]) => {
      setStorageItem(storageKey, next);
    });
    const next = remove({
      items,
      item,
      storageKey,
      message: "削除しました",
      persist,
      onRestored: jest.fn(),
    });
    expect(next).toEqual(items);
    expect(next).not.toBe(items);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist.mock.calls[0][0]).toBe(next);
    expect(getUndoOffer()).toBeNull();
  },
);
