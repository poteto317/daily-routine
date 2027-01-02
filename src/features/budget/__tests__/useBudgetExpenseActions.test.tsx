import { act, renderHook } from "@testing-library/react";

jest.mock("../budgetPageStateActions", () => ({
  createExpenseAddHandler: jest.fn(),
  createExpenseDeleteHandler: jest.fn(),
  createExpenseUpdateHandler: jest.fn(),
}));

import {
  createExpenseAddHandler,
  createExpenseDeleteHandler,
  createExpenseUpdateHandler,
} from "../budgetPageStateActions";
import { useBudgetExpenseActions } from "../useBudgetExpenseActions";

describe("useBudgetExpenseActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("add/update/delete handler を組み立てて委譲する", () => {
    const addHandler = jest.fn();
    const updateHandler = jest.fn();
    const deleteHandler = jest.fn();

    (createExpenseAddHandler as jest.Mock).mockReturnValue(addHandler);
    (createExpenseUpdateHandler as jest.Mock).mockReturnValue(updateHandler);
    (createExpenseDeleteHandler as jest.Mock).mockReturnValue(deleteHandler);

    const params = {
      currentMonth: "2026-03",
      currentDate: new Date("2026-03-07T00:00:00.000Z"),
      expenseDraft: { amount: "2500", categoryId: "category-books" },
      expenseDate: "2026-03-05",
      editingExpense: {
        id: "e-mar",
        amount: "3000",
        date: "2026-03-10",
        categoryId: "category-food",
      },
      setExpenses: jest.fn(),
      closeExpenseForm: jest.fn(),
      closeExpenseEdit: jest.fn(),
    };

    const { result } = renderHook(() => useBudgetExpenseActions(params));

    act(() => {
      result.current.handleAddExpense();
      result.current.handleUpdateExpense();
      result.current.handleDeleteExpense("e-mar");
    });

    expect(createExpenseAddHandler).toHaveBeenCalledWith({
      expenseDraft: params.expenseDraft,
      expenseDate: "2026-03-05",
      currentDate: params.currentDate,
      setExpenses: params.setExpenses,
      closeExpenseForm: params.closeExpenseForm,
    });
    expect(createExpenseUpdateHandler).toHaveBeenCalledWith({
      currentMonth: "2026-03",
      editingExpense: params.editingExpense,
      currentDate: params.currentDate,
      setExpenses: params.setExpenses,
      closeExpenseEdit: params.closeExpenseEdit,
    });
    expect(createExpenseDeleteHandler).toHaveBeenCalledWith({
      currentMonth: "2026-03",
      currentDate: params.currentDate,
      setExpenses: params.setExpenses,
      onRestored: expect.any(Function),
    });
    expect(addHandler).toHaveBeenCalled();
    expect(updateHandler).toHaveBeenCalled();
    expect(deleteHandler).toHaveBeenCalledWith("e-mar");
  });
});
