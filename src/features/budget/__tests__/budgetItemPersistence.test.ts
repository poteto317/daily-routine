import { deleteBudgetExpenseItemAndPersist } from "../budgetExpenseItemCrudPersistActions";
import { deleteBudgetIncomeItemAndPersist } from "../budgetIncomeItemCrudPersistActions";

it.each([deleteBudgetExpenseItemAndPersist, deleteBudgetIncomeItemAndPersist])(
  "削除了承時は対象がなくても一度だけ新しい配列を保存する %#",
  (remove) => {
    const item = {
      id: "gone",
      name: "旧項目",
      amount: 1,
      kind: "fixed" as const,
      createdAt: "2026-01-01T00:00:00Z",
    };
    const items = [{ ...item, id: "other" }];
    const persist = jest.fn();
    const confirmDelete = jest.fn(() => true);
    const next = remove({
      items,
      item,
      persist,
      confirmDelete,
      message: "削除",
    });
    expect(next).toEqual(items);
    expect(next).not.toBe(items);
    expect(confirmDelete).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist.mock.calls[0][0]).toBe(next);
  },
);
