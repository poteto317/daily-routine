import { act, fireEvent, render, screen } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { BudgetPage } from "../BudgetPage";
import { BudgetAllowanceSettingsPage } from "../components/BudgetAllowanceSettingsPage";
import { BudgetCategoryManagementPage } from "../components/BudgetCategoryManagementPage";
import {
  getBudgetCategories,
  getBudgetExpenseItems,
  getBudgetIncomeItems,
  getMonthlyExpenses,
  saveBudgetCategories,
  saveBudgetData,
  saveBudgetExpenseItems,
  saveBudgetIncomeItems,
} from "../storage";
import {
  createExpenseCategories,
  createFixedItem,
  createVariableItem,
} from "./budgetFixtures";

jest.mock("@/features/routine/pages/NavigationContext", () => ({
  useNavigationContext: () => jest.fn(),
}));

const undoDelete = () => {
  act(() => {
    expect(getUndoOffer()?.undo()).toBe("restored");
  });
};

let confirmSpy: jest.SpyInstance;

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
  confirmSpy = jest.spyOn(window, "confirm");
});

afterEach(() => {
  expect(confirmSpy).not.toHaveBeenCalled();
  confirmSpy.mockRestore();
});

describe("支出", () => {
  const createExpense = (id: string, date: string, amount: number) => ({
    id,
    date,
    amount,
    createdAt: `${date}T00:00:00.000Z`,
  });
  const savedIds = (month: string) =>
    getMonthlyExpenses(month).map(({ id }) => id);
  const deleteMarchExpense = () =>
    fireEvent.click(screen.getByRole("button", { name: "3月3日の支出を削除" }));

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T12:00:00+09:00"));
    saveBudgetData({
      expenses: {
        "2026-02": [createExpense("feb", "2026-02-10", 2222)],
        "2026-03": [
          createExpense("mar-1", "2026-03-03", 3333),
          createExpense("mar-2", "2026-03-05", 5555),
        ],
      },
    });
    render(<BudgetPage />);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("確認せずに消え、元に戻すと一覧と保存データに戻る", () => {
    deleteMarchExpense();

    expect(screen.queryByText("￥3,333")).not.toBeInTheDocument();
    expect(savedIds("2026-03")).toEqual(["mar-2"]);
    expect(getUndoOffer()?.message).toBe("支出を削除しました");

    undoDelete();

    expect(screen.getByText("￥3,333")).toBeInTheDocument();
    expect(savedIds("2026-03")).toEqual(["mar-1", "mar-2"]);
  });

  it("前の月へ移してから元に戻しても今見ている月の一覧のままで、支出は元の月に戻る", () => {
    deleteMarchExpense();
    fireEvent.click(screen.getByText("← 前月"));

    undoDelete();

    expect(screen.getByText("2026年 2月")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "2月10日の支出を削除" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^3月.*の支出を削除$/ }),
    ).not.toBeInTheDocument();
    expect(savedIds("2026-02")).toEqual(["feb"]);
    expect(savedIds("2026-03")).toEqual(["mar-1", "mar-2"]);

    fireEvent.click(screen.getByText("次月 →"));
    expect(
      screen.getByRole("button", { name: "3月3日の支出を削除" }),
    ).toBeInTheDocument();
  });
});

it("カテゴリは確認せずに消え、元に戻すと一覧と保存データに戻る", () => {
  const categories = createExpenseCategories();
  saveBudgetCategories(categories);
  render(<BudgetCategoryManagementPage />);

  fireEvent.click(screen.getByLabelText("ランチ を削除"));

  expect(screen.queryByText("🏷️ ランチ")).not.toBeInTheDocument();
  expect(getBudgetCategories()).toEqual([categories[1]]);
  expect(getUndoOffer()?.message).toBe("「ランチ」を削除しました");

  undoDelete();

  expect(screen.getByText("🏷️ ランチ")).toBeInTheDocument();
  expect(getBudgetCategories()).toEqual(categories);
});

describe("予算の項目", () => {
  const incomeItems = [
    {
      id: "income-1",
      name: "給与",
      amount: 300000,
      createdAt: "2026-05-01T00:00:00.000Z",
    },
  ];
  const expenseItems = [createFixedItem(), createVariableItem()];

  it.each([
    {
      name: "給与",
      getItems: getBudgetIncomeItems,
      before: incomeItems,
      after: [],
    },
    {
      name: "家賃",
      getItems: getBudgetExpenseItems,
      before: expenseItems,
      after: [expenseItems[1]],
    },
  ])(
    "$name は確認せずに消え、元に戻すと一覧と保存データに戻る",
    ({ name, getItems, before, after }) => {
      saveBudgetIncomeItems(incomeItems);
      saveBudgetExpenseItems(expenseItems);
      render(<BudgetAllowanceSettingsPage />);

      fireEvent.click(screen.getByLabelText(`${name}を削除`));

      expect(screen.queryByLabelText(`${name}を削除`)).not.toBeInTheDocument();
      expect(getItems()).toEqual(after);
      expect(getUndoOffer()?.message).toBe(`「${name}」を削除しました`);

      undoDelete();

      expect(screen.getByLabelText(`${name}を削除`)).toBeInTheDocument();
      expect(getItems()).toEqual(before);
    },
  );
});
