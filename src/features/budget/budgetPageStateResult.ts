import type { BudgetCategory, Expense } from "@/types/routine";
import type { EditingExpense, ExpenseFormDraft } from "./expenseFormModels";

type BudgetPageViewState = {
  categories: BudgetCategory[];
  currentDate: Date;
  dailyRemainingBudget: number;
  editingExpense: EditingExpense;
  expenseDraft: ExpenseFormDraft;
  expenseDate: string;
  expenses: Expense[];
  /** 日付のボタン・「➕」でフォームを開いた回数（フォームを見える位置へスクロールする合図） */
  formOpenRequest: number;
  isCurrentMonth: boolean;
  /** 未入力の日（今月の 1 日〜昨日で支出の記録が無い日。昇順の "YYYY-MM-DD"） */
  missingExpenseDates: string[];
  showExpenseForm: boolean;
  todayExpense: number;
};

type BudgetPageActions = {
  closeExpenseForm: () => void;
  onReceiptSaved: (date: string) => void;
  goToCurrentMonth: () => void;
  goToNextMonth: () => void;
  goToPreviousMonth: () => void;
  handleAddExpense: () => void;
  handleUpdateExpense: () => void;
  handleDeleteExpense: (expenseId: string) => void;
  handleExpenseAmountChange: (value: string) => void;
  handleExpenseDateChange: (value: string) => void;
  handleExpenseCategoryIdChange: (value: string) => void;
  handleEditExpenseAmountChange: (value: string) => void;
  handleEditExpenseDateChange: (value: string) => void;
  handleEditExpenseCategoryIdChange: (value: string) => void;
  navigateToCategoryManagement: () => void;
  navigateToSummary: () => void;
  openExpenseForm: () => void;
  /** 日付を入れて支出の追加フォームを開く（未入力の日のボタン） */
  startAddExpenseOnDate: (date: string) => void;
  startEditExpense: (expense: Expense) => void;
  cancelEditExpense: () => void;
};

type BudgetPageStateResultArgs = BudgetPageViewState & BudgetPageActions;

const createBudgetPageViewState = (
  source: BudgetPageViewState,
): BudgetPageViewState => ({
  categories: source.categories,
  currentDate: source.currentDate,
  dailyRemainingBudget: source.dailyRemainingBudget,
  editingExpense: source.editingExpense,
  expenseDraft: source.expenseDraft,
  expenseDate: source.expenseDate,
  expenses: source.expenses,
  formOpenRequest: source.formOpenRequest,
  isCurrentMonth: source.isCurrentMonth,
  missingExpenseDates: source.missingExpenseDates,
  showExpenseForm: source.showExpenseForm,
  todayExpense: source.todayExpense,
});

const createBudgetPageActions = (
  source: BudgetPageActions,
): BudgetPageActions => ({
  closeExpenseForm: source.closeExpenseForm,
  onReceiptSaved: source.onReceiptSaved,
  goToCurrentMonth: source.goToCurrentMonth,
  goToNextMonth: source.goToNextMonth,
  goToPreviousMonth: source.goToPreviousMonth,
  handleAddExpense: source.handleAddExpense,
  handleUpdateExpense: source.handleUpdateExpense,
  handleDeleteExpense: source.handleDeleteExpense,
  handleExpenseAmountChange: source.handleExpenseAmountChange,
  handleExpenseDateChange: source.handleExpenseDateChange,
  handleExpenseCategoryIdChange: source.handleExpenseCategoryIdChange,
  handleEditExpenseAmountChange: source.handleEditExpenseAmountChange,
  handleEditExpenseDateChange: source.handleEditExpenseDateChange,
  handleEditExpenseCategoryIdChange: source.handleEditExpenseCategoryIdChange,
  navigateToCategoryManagement: source.navigateToCategoryManagement,
  navigateToSummary: source.navigateToSummary,
  openExpenseForm: source.openExpenseForm,
  startAddExpenseOnDate: source.startAddExpenseOnDate,
  startEditExpense: source.startEditExpense,
  cancelEditExpense: source.cancelEditExpense,
});

export const createBudgetPageStateResult = (
  args: BudgetPageStateResultArgs,
) => ({
  view: createBudgetPageViewState(args),
  actions: createBudgetPageActions(args),
});
