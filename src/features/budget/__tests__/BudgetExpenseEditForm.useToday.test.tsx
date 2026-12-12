import { render, screen } from "@testing-library/react";

jest.mock("@/hooks/useToday", () => ({
  useJstTodayKey: jest.fn(),
}));

import { useJstTodayKey } from "@/hooks/useToday";
import { BudgetExpenseEditForm } from "../components/BudgetExpenseEditForm";

const categories = [
  { id: "cat-lunch", name: "ランチ", createdAt: "2026-05-01T00:00:00.000Z" },
  { id: "cat-book", name: "書籍", createdAt: "2026-05-01T00:00:00.000Z" },
];

const editingExpense = {
  id: "e1",
  amount: "0",
  date: "2026-05-21",
  categoryId: "cat-lunch",
};

const props = {
  categories,
  editingExpense,
  onCancelEdit: jest.fn(),
  onSaveEdit: jest.fn(),
  onEditDateChange: jest.fn(),
  onEditAmountChange: jest.fn(),
  onEditCategoryIdChange: jest.fn(),
};

describe("BudgetExpenseEditForm の 0 円の通知の今日は共通フック useJstTodayKey から取る", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-05-22T12:00:00+09:00"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("フックの今日（2026-05-20）では 05-21 は今日より前ではないので、0 円を通知する", () => {
    (useJstTodayKey as jest.Mock).mockReturnValue("2026-05-20");

    render(<BudgetExpenseEditForm {...props} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "0 円は、今日より前の日付だけ記録できます",
    );
  });

  it("フックの今日（2026-05-24）では 05-23 は今日より前なので、0 円を通知しない", () => {
    (useJstTodayKey as jest.Mock).mockReturnValue("2026-05-24");

    render(
      <BudgetExpenseEditForm
        {...props}
        editingExpense={{ ...editingExpense, date: "2026-05-23" }}
      />,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("再描画でフックの今日が変わると、金額・日付が同じままでも判定が追いつく", () => {
    (useJstTodayKey as jest.Mock).mockReturnValue("2026-05-21");
    const { rerender } = render(<BudgetExpenseEditForm {...props} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();

    (useJstTodayKey as jest.Mock).mockReturnValue("2026-05-22");
    rerender(
      <BudgetExpenseEditForm
        {...props}
        editingExpense={{ ...editingExpense, categoryId: "cat-book" }}
      />,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
