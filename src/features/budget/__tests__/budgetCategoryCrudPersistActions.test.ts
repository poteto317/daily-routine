import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import {
  createBudgetCategoryAndPersist,
  deleteBudgetCategoryAndPersist,
  renameBudgetCategoryAndPersist,
} from "../budgetCategoryCrudPersistActions";
import {
  addBudgetCategory,
  removeBudgetCategory,
  renameBudgetCategory,
} from "../budgetCategoryMutations";
import { getBudgetCategories, saveBudgetCategories } from "../storage";
import { STORAGE_KEY_BUDGET_CATEGORIES } from "../storageKeys";

jest.mock("../budgetCategoryMutations", () => ({
  addBudgetCategory: jest.fn(),
  removeBudgetCategory: jest.fn(),
  renameBudgetCategory: jest.fn(),
}));

const mockAddBudgetCategory = addBudgetCategory as jest.MockedFunction<
  typeof addBudgetCategory
>;
const mockRemoveBudgetCategory = removeBudgetCategory as jest.MockedFunction<
  typeof removeBudgetCategory
>;
const mockRenameBudgetCategory = renameBudgetCategory as jest.MockedFunction<
  typeof renameBudgetCategory
>;

const category = {
  id: "cat-1",
  name: "食料品",
  createdAt: "2026-05-01T00:00:00.000Z",
};

describe("budgetCategoryCrudPersistActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    clearUndoOffer();
  });

  describe("createBudgetCategoryAndPersist", () => {
    it("追加が成功した場合はpersistして新しい配列を返す", () => {
      const categories = [category];
      const nextCategories = [category, { ...category, id: "cat-2" }];
      mockAddBudgetCategory.mockReturnValue(nextCategories);
      const persist = jest.fn();

      const result = createBudgetCategoryAndPersist({
        categories,
        nameInput: "交通費",
        persist,
      });

      expect(mockAddBudgetCategory).toHaveBeenCalledWith(categories, "交通費");
      expect(persist).toHaveBeenCalledWith(nextCategories);
      expect(result).toBe(nextCategories);
    });

    it("追加されなかった場合はpersistせずnullを返す", () => {
      const categories = [category];
      mockAddBudgetCategory.mockReturnValue(categories);
      const persist = jest.fn();

      const result = createBudgetCategoryAndPersist({
        categories,
        nameInput: "   ",
        persist,
      });

      expect(persist).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });
  });

  describe("renameBudgetCategoryAndPersist", () => {
    it("有効な名前ならリネームしてpersistする", () => {
      const categories = [category];
      const nextCategories = [{ ...category, name: "食費" }];
      mockRenameBudgetCategory.mockReturnValue(nextCategories);
      const persist = jest.fn();

      const result = renameBudgetCategoryAndPersist({
        categories,
        categoryId: "cat-1",
        name: "  食費  ",
        persist,
      });

      expect(mockRenameBudgetCategory).toHaveBeenCalledWith(
        categories,
        "cat-1",
        "食費",
      );
      expect(persist).toHaveBeenCalledWith(nextCategories);
      expect(result).toBe(nextCategories);
    });

    it("空白のみの名前ではpersistせずnullを返す", () => {
      const categories = [category];
      const persist = jest.fn();

      const result = renameBudgetCategoryAndPersist({
        categories,
        categoryId: "cat-1",
        name: "   ",
        persist,
      });

      expect(mockRenameBudgetCategory).not.toHaveBeenCalled();
      expect(persist).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it("名前が変わらない場合はpersistせずnullを返す", () => {
      const categories = [category];
      const persist = jest.fn();

      const result = renameBudgetCategoryAndPersist({
        categories,
        categoryId: "cat-1",
        name: "  食料品  ",
        persist,
      });

      expect(mockRenameBudgetCategory).not.toHaveBeenCalled();
      expect(persist).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it("categoryIdが存在しない場合はpersistせずnullを返す", () => {
      const categories = [category];
      const persist = jest.fn();

      const result = renameBudgetCategoryAndPersist({
        categories,
        categoryId: "cat-404",
        name: "食費",
        persist,
      });

      expect(mockRenameBudgetCategory).not.toHaveBeenCalled();
      expect(persist).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });
  });

  describe("deleteBudgetCategoryAndPersist", () => {
    it("確認せずに削除して保存し、元に戻すと保存データを戻して読み直す", () => {
      const categories = [category];
      const nextCategories: typeof categories = [];
      mockRemoveBudgetCategory.mockReturnValue(nextCategories);
      saveBudgetCategories(categories);
      const persist = jest.fn(saveBudgetCategories);
      const onRestored = jest.fn();

      const result = deleteBudgetCategoryAndPersist({
        categories,
        category,
        storageKey: STORAGE_KEY_BUDGET_CATEGORIES,
        message: "削除しました",
        persist,
        onRestored,
      });

      expect(mockRemoveBudgetCategory).toHaveBeenCalledWith(
        categories,
        "cat-1",
      );
      expect(persist).toHaveBeenCalledWith(nextCategories);
      expect(result).toBe(nextCategories);
      expect(getBudgetCategories()).toEqual([]);
      expect(getUndoOffer()?.message).toBe("削除しました");

      expect(getUndoOffer()?.undo()).toBe("restored");
      expect(getBudgetCategories()).toEqual(categories);
      expect(onRestored).toHaveBeenCalledTimes(1);
    });
  });
});
