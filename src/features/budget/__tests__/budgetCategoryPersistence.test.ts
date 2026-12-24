import { deleteBudgetCategoryAndPersist } from "../budgetCategoryCrudPersistActions";

it("確認後に削除対象がなくても新しい配列を一度保存して返す", () => {
  const category = {
    id: "missing",
    name: "旧名",
    createdAt: "2026-05-01T00:00:00.000Z",
  };
  const categories = [{ ...category, id: "existing" }];
  const confirmDelete = jest.fn(() => true);
  const persist = jest.fn();

  const result = deleteBudgetCategoryAndPersist({
    categories,
    category,
    message: "削除しますか？",
    confirmDelete,
    persist,
  });

  expect(confirmDelete).toHaveBeenCalledTimes(1);
  expect(confirmDelete).toHaveBeenCalledWith("削除しますか？");
  expect(result).toEqual(categories);
  expect(result).not.toBe(categories);
  expect(persist).toHaveBeenCalledTimes(1);
  expect(persist.mock.calls[0][0]).toBe(result);
});
