import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { deleteTodoCategoryAndPersist } from "../todoCategoryCrudPersistActions";
import { saveTodoCategories } from "../storage";
import { STORAGE_KEY_TODO_CATEGORIES } from "../storageKeys";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
});

it("削除対象がなくても新しい配列を一度保存して返し、「元に戻す」は出さない", () => {
  const category = {
    id: "missing",
    name: "旧名",
    createdAt: "2026-05-01T00:00:00.000Z",
  };
  const categories = [{ ...category, id: "existing" }];
  saveTodoCategories(categories);
  const persist = jest.fn(saveTodoCategories);

  const result = deleteTodoCategoryAndPersist({
    categories,
    category,
    storageKey: STORAGE_KEY_TODO_CATEGORIES,
    message: "削除しました",
    persist,
    onRestored: jest.fn(),
  });

  expect(result).toEqual(categories);
  expect(result).not.toBe(categories);
  expect(persist).toHaveBeenCalledTimes(1);
  expect(persist.mock.calls[0][0]).toBe(result);
  expect(getUndoOffer()).toBeNull();
});
