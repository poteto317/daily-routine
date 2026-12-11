import { createBudgetPageInputHandlers } from "../budgetPageInputHandlers";

describe("budgetPageInputHandlers", () => {
  it("追加は draft の1キーだけ、編集は editing の1キーだけを patch する", () => {
    const patchExpenseDraft = jest.fn();
    const setExpenseDate = jest.fn();
    const patchEditingExpense = jest.fn();

    const handlers = createBudgetPageInputHandlers({
      patchExpenseDraft,
      setExpenseDate,
      patchEditingExpense,
    });

    handlers.handleExpenseAmountChange("1200");
    handlers.handleExpenseDateChange("2026-03-08");
    handlers.handleExpenseCategoryIdChange("category-transport");
    handlers.handleEditExpenseAmountChange("3000");
    handlers.handleEditExpenseDateChange("2026-03-10");
    handlers.handleEditExpenseCategoryIdChange("category-food");

    expect(patchExpenseDraft).toHaveBeenNthCalledWith(1, { amount: "1200" });
    expect(patchExpenseDraft).toHaveBeenNthCalledWith(2, {
      categoryId: "category-transport",
    });
    expect(setExpenseDate).toHaveBeenCalledWith("2026-03-08");
    expect(patchEditingExpense).toHaveBeenNthCalledWith(1, { amount: "3000" });
    expect(patchEditingExpense).toHaveBeenNthCalledWith(2, {
      date: "2026-03-10",
    });
    expect(patchEditingExpense).toHaveBeenNthCalledWith(3, {
      categoryId: "category-food",
    });
  });
});
