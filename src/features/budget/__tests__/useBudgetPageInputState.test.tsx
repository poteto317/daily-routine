import { act, renderHook } from "@testing-library/react";
import { useBudgetPageInputState } from "../useBudgetPageInputState";

describe("useBudgetPageInputState", () => {
  it("追加 draft の amount と categoryId だけを持ち、片方の更新でもう片方を消さない", () => {
    const { result } = renderHook(() =>
      useBudgetPageInputState({
        initialDraft: { amount: "1200", categoryId: "category-lunch" },
      }),
    );

    expect(result.current.expenseDraft).toEqual({
      amount: "1200",
      categoryId: "category-lunch",
    });
    expect(result.current.expenseDraft).not.toHaveProperty("date");

    act(() => {
      result.current.patchExpenseDraft({ amount: "2500" });
    });

    expect(result.current.expenseDraft).toEqual({
      amount: "2500",
      categoryId: "category-lunch",
    });

    act(() => {
      result.current.patchExpenseDraft({ categoryId: "category-books" });
    });

    expect(result.current.expenseDraft).toEqual({
      amount: "2500",
      categoryId: "category-books",
    });

    act(() => {
      result.current.patchExpenseDraft({
        amount: "3000",
        categoryId: undefined,
      });
    });

    expect(result.current.expenseDraft).toEqual({
      amount: "3000",
      categoryId: "category-books",
    });
  });
});
