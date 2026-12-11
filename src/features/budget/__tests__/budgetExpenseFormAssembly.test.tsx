import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { BudgetPage } from "../BudgetPage";
import { BudgetExpenseEditForm } from "../components/BudgetExpenseEditForm";
import { BudgetExpenseForm } from "../components/BudgetExpenseForm";
import { BudgetExpenseList } from "../components/BudgetExpenseList";
import { BudgetExpenseListItem } from "../components/BudgetExpenseListItem";
import { useBudgetPageState } from "../useBudgetPageState";

jest.mock("../useBudgetPageState", () => ({
  useBudgetPageState: jest.fn(),
}));

jest.mock("@/features/routine/pages/NavigationContext", () => ({
  useNavigationContext: jest.fn(() => jest.fn()),
}));

const mockUseBudgetPageState = useBudgetPageState as jest.MockedFunction<
  typeof useBudgetPageState
>;

const categories = [
  {
    id: "cat-sentinel-draft",
    name: "下書き哨兵",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "cat-sentinel-edit",
    name: "編集哨兵",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const savedExpense = {
  id: "e1",
  date: "2026-03-06",
  amount: 111,
  categoryId: "cat-sentinel-draft",
  createdAt: "2026-03-06T00:00:00.000Z",
};

const DRAFT_AMOUNT = "4242";
const DRAFT_CATEGORY = "cat-sentinel-draft";
const DRAFT_DATE = "2026-03-07";
const EDIT_AMOUNT = "7575";
const EDIT_DATE = "2026-03-11";
const EDIT_CATEGORY = "cat-sentinel-edit";

const createPageState = () => ({
  view: {
    categories,
    currentDate: new Date("2026-03-07T00:00:00+09:00"),
    dailyRemainingBudget: 1200,
    expenseDraft: { amount: DRAFT_AMOUNT, categoryId: DRAFT_CATEGORY },
    expenseDate: DRAFT_DATE,
    expenses: [savedExpense],
    editingExpense: {
      id: "e1",
      amount: EDIT_AMOUNT,
      date: EDIT_DATE,
      categoryId: EDIT_CATEGORY,
    },
    isCurrentMonth: true,
    missingExpenseDates: [] as string[],
    formOpenRequest: 0,
    showExpenseForm: true,
    todayExpense: 3000,
  },
  actions: {
    closeExpenseForm: jest.fn(),
    goToCurrentMonth: jest.fn(),
    goToNextMonth: jest.fn(),
    goToPreviousMonth: jest.fn(),
    handleAddExpense: jest.fn(),
    handleUpdateExpense: jest.fn(),
    handleDeleteExpense: jest.fn(),
    handleExpenseAmountChange: jest.fn(),
    handleExpenseDateChange: jest.fn(),
    handleExpenseCategoryIdChange: jest.fn(),
    handleEditExpenseAmountChange: jest.fn(),
    handleEditExpenseDateChange: jest.fn(),
    handleEditExpenseCategoryIdChange: jest.fn(),
    startEditExpense: jest.fn(),
    cancelEditExpense: jest.fn(),
    navigateToCategoryManagement: jest.fn(),
    navigateToSummary: jest.fn(),
    openExpenseForm: jest.fn(),
    startAddExpenseOnDate: jest.fn(),
  },
});

describe("Page から支出フォーム leaf までのオブジェクト受け渡し", () => {
  it("draft と editing の別哨兵が、追加フォームと編集フォームへ別々に届く", () => {
    mockUseBudgetPageState.mockReturnValue(createPageState() as never);

    render(<BudgetPage />);

    const amountInputs = screen.getAllByPlaceholderText("例: 1500");
    expect(amountInputs[0]).toHaveValue(Number(DRAFT_AMOUNT));
    expect(amountInputs[1]).toHaveValue(Number(EDIT_AMOUNT));
    expect(screen.getAllByLabelText(/カテゴリ/)[0]).toHaveValue(DRAFT_CATEGORY);
    expect(screen.getAllByLabelText(/カテゴリ/)[1]).toHaveValue(EDIT_CATEGORY);
    expect(screen.getAllByLabelText("日付（日）")[0]).toHaveValue(DRAFT_DATE);
    expect(screen.getAllByLabelText("日付（日）")[1]).toHaveValue(EDIT_DATE);
  });

  it("draft を省くと型エラーになる", () => {
    const element = (
      // @ts-expect-error draft は必須
      <BudgetExpenseForm
        categories={[]}
        date="2026-03-07"
        scrollRequestKey={0}
        onAdd={() => undefined}
        onAmountChange={() => undefined}
        onCancel={() => undefined}
        onCategoryIdChange={() => undefined}
        onDateChange={() => undefined}
      />
    );
    expect(element).toBeTruthy();
  });

  it("editingExpense を省くと型エラーになる", () => {
    const element = (
      // @ts-expect-error editingExpense は必須
      <BudgetExpenseList
        categories={[]}
        expenses={[]}
        onStartEdit={() => undefined}
        onCancelEdit={() => undefined}
        onSaveEdit={() => undefined}
        onEditDateChange={() => undefined}
        onEditAmountChange={() => undefined}
        onEditCategoryIdChange={() => undefined}
        onDelete={() => undefined}
      />
    );
    expect(element as ReactElement).toBeTruthy();
  });

  it("BudgetExpenseListItem で editingExpense を省くと型エラーになる", () => {
    const element = (
      // @ts-expect-error editingExpense は必須
      <BudgetExpenseListItem
        expense={savedExpense}
        category={undefined}
        categories={[]}
        onStartEdit={() => undefined}
        onCancelEdit={() => undefined}
        onSaveEdit={() => undefined}
        onEditDateChange={() => undefined}
        onEditAmountChange={() => undefined}
        onEditCategoryIdChange={() => undefined}
        onDelete={() => undefined}
      />
    );
    expect(element as ReactElement).toBeTruthy();
  });

  it("BudgetExpenseEditForm で editingExpense を省くと型エラーになる", () => {
    const element = (
      // @ts-expect-error editingExpense は必須
      <BudgetExpenseEditForm
        categories={[]}
        onCancelEdit={() => undefined}
        onSaveEdit={() => undefined}
        onEditDateChange={() => undefined}
        onEditAmountChange={() => undefined}
        onEditCategoryIdChange={() => undefined}
      />
    );
    expect(element as ReactElement).toBeTruthy();
  });
});
