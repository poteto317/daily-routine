import {
  createExpenseAddHandler,
  createExpenseDeleteHandler,
  createExpenseUpdateHandler,
} from "../budgetMutationActions";

jest.mock("../budgetPageStateHelpers", () => ({
  getMonthStateSnapshot: jest.fn(),
}));

jest.mock("../budgetPageStateLogic", () => ({
  buildExpensePayload: jest.fn(),
}));

jest.mock("../stateActions", () => ({
  addExpenseFromInput: jest.fn(),
  deleteExpenseAndRefresh: jest.fn(),
  updateExpenseFromInput: jest.fn(),
}));

jest.mock("../storage", () => ({
  addExpense: jest.fn(),
  deleteExpense: jest.fn(),
  updateExpense: jest.fn(),
}));

import { buildExpensePayload } from "../budgetPageStateLogic";
import {
  addExpenseFromInput,
  deleteExpenseAndRefresh,
  updateExpenseFromInput,
} from "../stateActions";
import { addExpense, deleteExpense, updateExpense } from "../storage";

describe("budgetMutationActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("支出追加 handler が追加 action を構築する", () => {
    const setExpenses = jest.fn();
    const closeExpenseForm = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    const expenseDraft = { amount: "2500", categoryId: "category-books" };

    createExpenseAddHandler({
      expenseDraft,
      expenseDate: "2026-03-05",
      currentDate,
      setExpenses,
      closeExpenseForm,
    })();

    expect(addExpenseFromInput).toHaveBeenCalledWith({
      draft: expenseDraft,
      expenseDate: "2026-03-05",
      todayKey: expect.any(String),
      buildPayload: buildExpensePayload,
      saveExpense: addExpense,
      currentDate,
      getSnapshot: expect.any(Function),
      setExpenses,
      closeExpenseForm,
    });
  });

  it("支出更新 handler が更新 action を構築する", () => {
    const setExpenses = jest.fn();
    const closeExpenseEdit = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    const editingExpense = {
      id: "e-mar",
      amount: "2500",
      date: "2026-03-05",
      categoryId: "category-books",
    };

    createExpenseUpdateHandler({
      currentMonth: "2026-03",
      editingExpense,
      currentDate,
      setExpenses,
      closeExpenseEdit,
    })();

    expect(updateExpenseFromInput).toHaveBeenCalledWith({
      currentMonth: "2026-03",
      editingExpense,
      todayKey: expect.any(String),
      buildPayload: buildExpensePayload,
      saveExpense: updateExpense,
      currentDate,
      getSnapshot: expect.any(Function),
      setExpenses,
      closeExpenseEdit,
    });
  });

  it("編集対象が無い場合は支出更新 action を呼ばない", () => {
    createExpenseUpdateHandler({
      currentMonth: "2026-03",
      editingExpense: {
        id: null,
        amount: "2500",
        date: "2026-03-05",
        categoryId: "",
      },
      currentDate: new Date("2026-03-07T00:00:00.000Z"),
      setExpenses: jest.fn(),
      closeExpenseEdit: jest.fn(),
    })();

    expect(updateExpenseFromInput).not.toHaveBeenCalled();
  });

  it("削除 handler を構築する", () => {
    const setExpenses = jest.fn();
    const onRestored = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    createExpenseDeleteHandler({
      currentMonth: "2026-03",
      currentDate,
      setExpenses,
      onRestored,
    })("e-mar");

    expect(deleteExpenseAndRefresh).toHaveBeenCalledWith({
      currentMonth: "2026-03",
      expenseId: "e-mar",
      message: "支出を削除しました",
      deleteExpense,
      onRestored,
      currentDate,
      getSnapshot: expect.any(Function),
      setExpenses,
    });
  });
});
