import { act, renderHook } from "@testing-library/react";
import { useBudgetExpenseEditState } from "../useBudgetExpenseEditState";

const expense = {
  id: "e1",
  date: "2026-03-05",
  amount: 2500,
  categoryId: "category-books",
  createdAt: "2026-03-05T00:00:00.000Z",
};

describe("useBudgetExpenseEditState", () => {
  it("初期状態では編集対象なし", () => {
    const { result } = renderHook(() => useBudgetExpenseEditState());

    expect(result.current.editingExpense).toEqual({
      id: null,
      amount: "",
      date: "",
      categoryId: "",
    });
  });

  it("startEditExpenseで対象支出の4フィールドを同時にセットする", () => {
    const { result } = renderHook(() => useBudgetExpenseEditState());

    act(() => {
      result.current.startEditExpense(expense);
    });

    expect(result.current.editingExpense).toEqual({
      id: "e1",
      amount: "2500",
      date: "2026-03-05",
      categoryId: "category-books",
    });
  });

  it("追加時刻（usedTime）は編集対象に含めない（追加時刻であり、実際に使った時刻ではないため）", () => {
    const { result } = renderHook(() => useBudgetExpenseEditState());

    act(() => {
      result.current.startEditExpense({
        id: "e1",
        date: "2026-03-05",
        amount: 2500,
        createdAt: "2026-03-05T00:00:00.000Z",
        usedTime: "16:20",
      });
    });

    expect(result.current.editingExpense).not.toHaveProperty("usedTime");
    expect(result.current).not.toHaveProperty("editingExpenseUsedTime");
    expect(result.current).not.toHaveProperty("setEditingExpenseUsedTime");
  });

  it("categoryId未設定の支出は空文字として編集stateへセットする", () => {
    const { result } = renderHook(() => useBudgetExpenseEditState());

    act(() => {
      result.current.startEditExpense({
        id: "e2",
        date: "2026-03-06",
        amount: 800,
        createdAt: "2026-03-06T00:00:00.000Z",
      });
    });

    expect(result.current.editingExpense.categoryId).toBe("");
    expect(result.current.editingExpense.id).toBe("e2");
  });

  it("金額だけの patch は日付とカテゴリを消さない", () => {
    const { result } = renderHook(() => useBudgetExpenseEditState());

    act(() => {
      result.current.startEditExpense(expense);
    });

    act(() => {
      result.current.patchEditingExpense({ amount: "3000", date: undefined });
    });

    expect(result.current.editingExpense).toEqual({
      id: "e1",
      amount: "3000",
      date: "2026-03-05",
      categoryId: "category-books",
    });
  });

  it("cancelEditExpenseはidだけをnullにし、金額・日付・カテゴリは残す", () => {
    const { result } = renderHook(() => useBudgetExpenseEditState());

    act(() => {
      result.current.startEditExpense(expense);
    });

    act(() => {
      result.current.cancelEditExpense();
    });

    expect(result.current.editingExpense).toEqual({
      id: null,
      amount: "2500",
      date: "2026-03-05",
      categoryId: "category-books",
    });
  });
});
