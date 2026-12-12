import { render, screen } from "@testing-library/react";

jest.mock("@/hooks/useToday", () => ({
  useJstTodayKey: jest.fn(),
}));

import { useJstTodayKey } from "@/hooks/useToday";
import { BudgetExpenseForm } from "../components/BudgetExpenseForm";

const props = {
  categories: [],
  draft: { amount: "0", categoryId: "" },
  date: "2026-03-06",
  scrollRequestKey: 0,
  onAdd: jest.fn(),
  onAmountChange: jest.fn(),
  onCancel: jest.fn(),
  onCategoryIdChange: jest.fn(),
  onDateChange: jest.fn(),
};

// 0 円の通知の判定に使う今日は、共通フック useJstTodayKey の値で決める。
describe("BudgetExpenseForm の 0 円の通知の今日は共通フック useJstTodayKey から取る", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-03-07T12:00:00+09:00"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("フックの今日（2026-03-05）では 03-06 は今日より前ではないので、0 円を通知する", () => {
    (useJstTodayKey as jest.Mock).mockReturnValue("2026-03-05");

    render(<BudgetExpenseForm {...props} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "0 円は、今日より前の日付だけ記録できます",
    );
  });

  it("フックの今日（2026-03-09）では 03-08 は今日より前なので、0 円を通知しない", () => {
    (useJstTodayKey as jest.Mock).mockReturnValue("2026-03-09");

    render(<BudgetExpenseForm {...props} date="2026-03-08" />);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("再描画でフックの今日が変わると、金額・日付が同じままでも判定が追いつく", () => {
    (useJstTodayKey as jest.Mock).mockReturnValue("2026-03-06");
    const { rerender } = render(<BudgetExpenseForm {...props} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();

    (useJstTodayKey as jest.Mock).mockReturnValue("2026-03-07");
    rerender(
      <BudgetExpenseForm
        {...props}
        draft={{ amount: "0", categoryId: "c1" }}
      />,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
