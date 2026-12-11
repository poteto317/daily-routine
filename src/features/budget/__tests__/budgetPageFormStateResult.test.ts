import { createBudgetPageFormStateResult } from "../budgetPageFormStateResult";

describe("createBudgetPageFormStateResult", () => {
  it("input と visibility と form actions の公開 shape をまとめて返す", () => {
    const visibilityState = {
      showExpenseForm: true,
      setShowExpenseForm: jest.fn(),
    };
    const inputState = {
      expenseDraft: { amount: "1200", categoryId: "category-lunch" },
      patchExpenseDraft: jest.fn(),
    };
    const closeExpenseForm = jest.fn();
    const openExpenseForm = jest.fn();

    const result = createBudgetPageFormStateResult({
      visibilityState,
      inputState,
      closeExpenseForm,
      openExpenseForm,
    });

    expect(result).toEqual({
      ...inputState,
      ...visibilityState,
      closeExpenseForm,
      openExpenseForm,
    });
  });
});
