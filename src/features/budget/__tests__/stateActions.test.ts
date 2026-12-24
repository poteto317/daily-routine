import type { MonthStateSnapshot } from "../budgetPageStateHelpers";
import {
  addExpenseFromInput,
  closeExpenseInputForm,
  deleteExpenseAndRefresh,
  navigateBudgetMonth,
  syncBudgetMonthData,
  updateExpenseFromInput,
} from "../stateActions";

const snapshot: MonthStateSnapshot = {
  monthKey: "2026-03",
  expenses: [
    {
      id: "e1",
      date: "2026-03-07",
      amount: 1200,
      createdAt: "2026-03-07T00:00:00.000Z",
    },
  ],
  defaultExpenseDate: "2026-03-07",
};

describe("budget stateActions", () => {
  it("月スナップショットを state setter へ反映する", () => {
    const setExpenses = jest.fn();
    const setExpenseDate = jest.fn();

    syncBudgetMonthData({
      date: new Date("2026-03-07T00:00:00.000Z"),
      getSnapshot: () => snapshot,
      setExpenses,
      setExpenseDate,
    });

    expect(setExpenses).toHaveBeenCalledWith(snapshot.expenses);
    expect(setExpenseDate).toHaveBeenCalledWith("2026-03-07");
  });

  it("日付から月スナップショットを再同期する", () => {
    const getSnapshot = jest.fn(() => snapshot);
    const setExpenses = jest.fn();
    const setExpenseDate = jest.fn();
    const date = new Date("2026-03-07T00:00:00.000Z");

    expect(
      syncBudgetMonthData({
        date,
        getSnapshot,
        setExpenses,
        setExpenseDate,
      }),
    ).toBe(snapshot);

    expect(getSnapshot).toHaveBeenCalledWith(date);
    expect(setExpenses).toHaveBeenCalledWith(snapshot.expenses);
  });

  it("支出フォームを閉じると amount と categoryId だけを空にする", () => {
    const setShowExpenseForm = jest.fn();
    const patchExpenseDraft = jest.fn();

    closeExpenseInputForm({
      setShowExpenseForm,
      patchExpenseDraft,
    });

    expect(setShowExpenseForm).toHaveBeenCalledWith(false);
    expect(patchExpenseDraft).toHaveBeenCalledTimes(1);
    expect(patchExpenseDraft).toHaveBeenCalledWith({
      amount: "",
      categoryId: "",
    });
  });

  it("月移動時に日付更新と再同期を行う", () => {
    const setCurrentDate = jest.fn();
    const syncMonthData = jest.fn();
    const nextDate = new Date("2026-04-01T00:00:00.000Z");

    navigateBudgetMonth({ nextDate, setCurrentDate, syncMonthData });

    expect(setCurrentDate).toHaveBeenCalledWith(nextDate);
    expect(syncMonthData).toHaveBeenCalledWith(nextDate);
  });

  it("有効な支出入力だけ保存して一覧を更新する", () => {
    const saveExpense = jest.fn();
    const getSnapshot = jest.fn(() => snapshot);
    const setExpenses = jest.fn();
    const closeExpenseForm = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    expect(
      addExpenseFromInput({
        draft: { amount: "2500", categoryId: "category-books" },
        expenseDate: "2026-03-05",
        todayKey: "2026-03-07",
        buildPayload: ({ draft, expenseDate }) => ({
          amount: Number(draft.amount),
          date: expenseDate,
          categoryId: draft.categoryId || undefined,
        }),
        saveExpense,
        currentDate,
        getSnapshot,
        setExpenses,
        closeExpenseForm,
      }),
    ).toBe(true);

    expect(saveExpense).toHaveBeenCalledWith(
      "2026-03-05",
      2500,
      "category-books",
    );
    expect(setExpenses).toHaveBeenCalledWith(snapshot.expenses);
    expect(closeExpenseForm).toHaveBeenCalled();

    expect(
      addExpenseFromInput({
        draft: { amount: "", categoryId: "" },
        expenseDate: "2026-03-05",
        todayKey: "2026-03-07",
        buildPayload: () => null,
        saveExpense,
        currentDate,
        getSnapshot,
        setExpenses,
        closeExpenseForm,
      }),
    ).toBe(false);
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(getSnapshot).toHaveBeenCalledWith(currentDate);
    expect(saveExpense.mock.invocationCallOrder[0]).toBeLessThan(
      getSnapshot.mock.invocationCallOrder[0],
    );
    expect(getSnapshot.mock.invocationCallOrder[0]).toBeLessThan(
      setExpenses.mock.invocationCallOrder[0],
    );
    expect(setExpenses.mock.invocationCallOrder[0]).toBeLessThan(
      closeExpenseForm.mock.invocationCallOrder[0],
    );
  });

  it("有効な支出編集だけ保存して一覧を更新し編集を閉じる", () => {
    const saveExpense = jest.fn();
    const getSnapshot = jest.fn(() => snapshot);
    const setExpenses = jest.fn();
    const closeExpenseEdit = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    expect(
      updateExpenseFromInput({
        currentMonth: "2026-03",
        editingExpense: {
          id: "e1",
          amount: "2500",
          date: "2026-03-05",
          categoryId: "category-books",
        },
        todayKey: "2026-03-07",
        buildPayload: ({ draft, expenseDate }) => ({
          amount: Number(draft.amount),
          date: expenseDate,
          categoryId: draft.categoryId || undefined,
        }),
        saveExpense,
        currentDate,
        getSnapshot,
        setExpenses,
        closeExpenseEdit,
      }),
    ).toBe(true);

    expect(saveExpense).toHaveBeenCalledWith("2026-03", "e1", {
      date: "2026-03-05",
      amount: 2500,
      categoryId: "category-books",
    });
    expect(setExpenses).toHaveBeenCalledWith(snapshot.expenses);
    expect(closeExpenseEdit).toHaveBeenCalled();
  });

  it("支出編集でcategoryIdが未指定の場合はupdatesにcategoryId: undefinedを含めて渡す", () => {
    const saveExpense = jest.fn();
    const getSnapshot = jest.fn(() => snapshot);
    const setExpenses = jest.fn();
    const closeExpenseEdit = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    expect(
      updateExpenseFromInput({
        currentMonth: "2026-03",
        editingExpense: {
          id: "e1",
          amount: "2500",
          date: "2026-03-05",
          categoryId: "",
        },
        todayKey: "2026-03-07",
        buildPayload: ({ draft, expenseDate }) => ({
          amount: Number(draft.amount),
          date: expenseDate,
          categoryId: draft.categoryId || undefined,
        }),
        saveExpense,
        currentDate,
        getSnapshot,
        setExpenses,
        closeExpenseEdit,
      }),
    ).toBe(true);

    expect(saveExpense).toHaveBeenCalledWith("2026-03", "e1", {
      date: "2026-03-05",
      amount: 2500,
      categoryId: undefined,
    });
  });

  it("無効な支出編集では何も保存せず編集を開いたままにする", () => {
    const saveExpense = jest.fn();
    const getSnapshot = jest.fn(() => snapshot);
    const setExpenses = jest.fn();
    const closeExpenseEdit = jest.fn();

    expect(
      updateExpenseFromInput({
        currentMonth: "2026-03",
        editingExpense: {
          id: "e1",
          amount: "",
          date: "2026-03-05",
          categoryId: "",
        },
        todayKey: "2026-03-07",
        buildPayload: () => null,
        saveExpense,
        currentDate: new Date("2026-03-07T00:00:00.000Z"),
        getSnapshot,
        setExpenses,
        closeExpenseEdit,
      }),
    ).toBe(false);

    expect(saveExpense).not.toHaveBeenCalled();
    expect(setExpenses).not.toHaveBeenCalled();
    expect(closeExpenseEdit).not.toHaveBeenCalled();
  });

  it("支出削除後に一覧を更新する", () => {
    const removeExpense = jest.fn();
    const getSnapshot = jest.fn(() => snapshot);
    const setExpenses = jest.fn();
    const currentDate = new Date("2026-03-07T00:00:00.000Z");

    deleteExpenseAndRefresh({
      currentMonth: "2026-03",
      expenseId: "e1",
      deleteExpense: removeExpense,
      currentDate,
      getSnapshot,
      setExpenses,
    });

    expect(getSnapshot).toHaveBeenCalledWith(currentDate);
    expect(removeExpense.mock.invocationCallOrder[0]).toBeLessThan(
      getSnapshot.mock.invocationCallOrder[0],
    );
    expect(removeExpense).toHaveBeenCalledWith("2026-03", "e1");
    expect(setExpenses).toHaveBeenCalledWith(snapshot.expenses);
  });
});
