import {
  createBudgetPageActions,
  createBudgetPageStateResult,
  createBudgetPageViewState,
} from "../budgetPageStateResult";

describe("budgetPageStateResult", () => {
  it("budget page の公開 state を組み立てる", () => {
    const currentDate = new Date("2026-03-07T00:00:00.000Z");
    const expenses = [
      {
        id: "e1",
        date: "2026-03-06",
        amount: 1200,
        createdAt: "2026-03-06T00:00:00.000Z",
      },
    ];
    const categories = [
      {
        id: "category-books",
        name: "書籍",
        createdAt: "2026-03-01T00:00:00.000Z",
      },
    ];
    const closeExpenseForm = jest.fn();
    const goToCurrentMonth = jest.fn();
    const goToNextMonth = jest.fn();
    const goToPreviousMonth = jest.fn();
    const handleAddExpense = jest.fn();
    const handleUpdateExpense = jest.fn();
    const handleDeleteExpense = jest.fn();
    const handleExpenseAmountChange = jest.fn();
    const handleExpenseDateChange = jest.fn();
    const handleExpenseCategoryIdChange = jest.fn();
    const handleEditExpenseAmountChange = jest.fn();
    const handleEditExpenseDateChange = jest.fn();
    const handleEditExpenseCategoryIdChange = jest.fn();
    const navigateToCategoryManagement = jest.fn();
    const navigateToSummary = jest.fn();
    const openExpenseForm = jest.fn();
    const startAddExpenseOnDate = jest.fn();
    const startEditExpense = jest.fn();
    const missingExpenseDates = ["2026-03-01", "2026-03-02"];
    const cancelEditExpense = jest.fn();
    const expenseDraft = { amount: "2500", categoryId: "category-books" };
    const editingExpense = {
      id: "e1",
      amount: "3000",
      date: "2026-03-10",
      categoryId: "category-books",
    };

    const result = createBudgetPageStateResult({
      categories,
      closeExpenseForm,
      currentDate,
      dailyRemainingBudget: 1200,
      editingExpense,
      expenseDraft,
      expenseDate: "2026-03-05",
      expenses,
      goToCurrentMonth,
      goToNextMonth,
      goToPreviousMonth,
      handleAddExpense,
      handleUpdateExpense,
      handleDeleteExpense,
      handleExpenseAmountChange,
      handleExpenseDateChange,
      handleExpenseCategoryIdChange,
      handleEditExpenseAmountChange,
      handleEditExpenseDateChange,
      handleEditExpenseCategoryIdChange,
      isCurrentMonth: true,
      missingExpenseDates,
      navigateToCategoryManagement,
      navigateToSummary,
      openExpenseForm,
      startAddExpenseOnDate,
      formOpenRequest: 4,
      startEditExpense,
      cancelEditExpense,
      showExpenseForm: false,
      todayExpense: 300,
    });

    const view = {
      categories,
      currentDate,
      dailyRemainingBudget: 1200,
      editingExpense,
      expenseDraft,
      expenseDate: "2026-03-05",
      expenses,
      formOpenRequest: 4,
      isCurrentMonth: true,
      missingExpenseDates,
      showExpenseForm: false,
      todayExpense: 300,
    };
    const actions = {
      closeExpenseForm,
      goToCurrentMonth,
      goToNextMonth,
      goToPreviousMonth,
      handleAddExpense,
      handleUpdateExpense,
      handleDeleteExpense,
      handleExpenseAmountChange,
      handleExpenseDateChange,
      handleExpenseCategoryIdChange,
      handleEditExpenseAmountChange,
      handleEditExpenseDateChange,
      handleEditExpenseCategoryIdChange,
      navigateToCategoryManagement,
      navigateToSummary,
      openExpenseForm,
      startAddExpenseOnDate,
      startEditExpense,
      cancelEditExpense,
    };

    expect(createBudgetPageViewState(view)).toEqual(view);
    expect(createBudgetPageActions(actions)).toEqual(actions);
    expect(result.view).toEqual(view);
    expect(result.view).not.toHaveProperty("expenseAmount");
    expect(result.view).not.toHaveProperty("expenseCategoryId");
    expect(result.view).not.toHaveProperty("editingExpenseAmount");
    expect(result.view).not.toHaveProperty("editingExpenseDate");
    expect(result.view).not.toHaveProperty("editingExpenseCategoryId");
    expect(result.actions).toEqual(actions);
    expect(result.actions).not.toHaveProperty("expenseDraft");
    expect(result.actions).not.toHaveProperty("editingExpense");
    expect(Object.keys(result)).toEqual(["view", "actions"]);
  });
});
