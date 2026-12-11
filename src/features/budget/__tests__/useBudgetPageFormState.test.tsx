import { act, renderHook } from "@testing-library/react";
import { useBudgetPageFormState } from "../useBudgetPageFormState";

describe("useBudgetPageFormState", () => {
  const initialState = {
    showExpenseForm: false,
    expenseAmount: "",
    expenseCategoryId: "",
  };

  it("初期フォーム状態を expenseDraft として公開する", () => {
    const { result } = renderHook(() =>
      useBudgetPageFormState({ initialState }),
    );

    expect(result.current.showExpenseForm).toBe(false);
    expect(result.current.expenseDraft).toEqual({
      amount: "",
      categoryId: "",
    });

    act(() => {
      result.current.patchExpenseDraft({ amount: "1200" });
    });

    expect(result.current.expenseDraft).toEqual({
      amount: "1200",
      categoryId: "",
    });

    act(() => {
      result.current.patchExpenseDraft({ categoryId: "category-lunch" });
    });

    expect(result.current.expenseDraft).toEqual({
      amount: "1200",
      categoryId: "category-lunch",
    });
  });

  it("close は amount と categoryId だけを空にし、日付用のフィールドは持たない", () => {
    const { result } = renderHook(() =>
      useBudgetPageFormState({ initialState }),
    );

    act(() => {
      result.current.openExpenseForm();
    });

    expect(result.current.showExpenseForm).toBe(true);

    act(() => {
      result.current.patchExpenseDraft({
        amount: "999",
        categoryId: "category-books",
      });
      result.current.closeExpenseForm();
    });

    expect(result.current.showExpenseForm).toBe(false);
    expect(result.current.expenseDraft).toEqual({
      amount: "",
      categoryId: "",
    });
    expect(result.current).not.toHaveProperty("expenseDate");
  });
});
