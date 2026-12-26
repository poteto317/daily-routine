import { render, screen, fireEvent } from "@testing-library/react";
import { setCurrentUserId, getUserScopedKey } from "@/lib/storage/core";
import { saveBudgetData } from "../../storageData";
import {
  date,
  milk,
  bread,
  partial,
  receipt,
  legacy,
} from "../__fixtures__/expenses";
import { applyReceipt } from "../receiptExpense";
import { remainingYen } from "../matching";
import { useExpenseMatch } from "../useExpenseMatch";
import { ExpenseMatches } from "../ExpenseMatches";
import type { MatchMode } from "../matching";

const category = { id: "cat", name: "食品", createdAt: receipt.createdAt };
function Form({
  mode,
  amount,
  day = date,
}: {
  mode: MatchMode;
  amount: number;
  day?: string;
}) {
  const match = useExpenseMatch(mode, day, amount);
  return (
    <>
      <ExpenseMatches
        match={match}
        categories={[category]}
        names={
          new Map([
            ["milk", "牛乳"],
            ["bread", "パン"],
          ])
        }
      />
      <button disabled={!match.review}>
        {match.review ? JSON.stringify(match.review.ids) : "保存"}
      </button>
    </>
  );
}
const separate = () => screen.getByLabelText("別の会計として登録");
const save = () => screen.getByRole("button", { name: /^\[|^保存/ });
beforeEach(() => {
  localStorage.clear();
  setCurrentUserId("a");
});
afterEach(() => {
  setCurrentUserId(null);
  localStorage.clear();
});
it("同額の自動選択を別会計に変更し、入力の変更後は選び直す", () => {
  saveBudgetData({
    expenses: { "2026-12": [{ ...milk, categoryId: category.id }, bread] },
  });
  const { rerender } = render(<Form mode="receipt" amount={200} />);
  const option = screen.getByLabelText(/牛乳/);
  expect(option).toBeChecked();
  expect(option).toHaveAccessibleName(/食品/);
  expect(save()).toHaveTextContent('["milk"]');
  fireEvent.click(separate());
  expect(option).not.toBeChecked();
  expect(save()).toHaveTextContent("[]");
  rerender(<Form mode="receipt" amount={500} />);
  expect(save()).toBeDisabled();
  fireEvent.click(option);
  fireEvent.click(screen.getByLabelText(/パン/));
  expect(save()).toHaveTextContent('["milk","bread"]');
  rerender(<Form mode="receipt" amount={500} day="2026-12-02" />);
  expect(save()).toHaveTextContent("[]");
  expect(screen.queryByLabelText(/牛乳/)).toBeNull();
  rerender(<Form mode="receipt" amount={500} />);
  expect(save()).toBeDisabled();
});
it("レシートまたは旧支出を1件まで選び、追加する購入を確認できる", () => {
  saveBudgetData({ expenses: { "2026-12": [legacy, receipt, bread] } });
  render(<Form mode="receipt" amount={800} />);
  expect(save()).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: /レシート/ }));
  expect(screen.getByRole("checkbox", { name: /登録元不明/ })).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/パン/));
  expect(save()).toHaveTextContent('["receipt","bread"]');
  fireEvent.click(separate());
  expect(screen.getByLabelText(/登録元不明/)).toBeEnabled();
  expect(save()).toHaveTextContent("[]");
});
it("値引きの差と支払合計の優先を明示する", () => {
  saveBudgetData({ expenses: { "2026-12": [milk, bread] } });
  render(<Form mode="receipt" amount={450} />);
  fireEvent.click(screen.getByLabelText(/牛乳/));
  fireEvent.click(screen.getByLabelText(/パン/));
  expect(screen.getByText(/50円多/)).toHaveTextContent("450円");
});
it("購入時は1つの会計だけを選べ、割当済みのレシートは手動で選ぶ", () => {
  saveBudgetData({ expenses: { "2026-12": [partial, legacy] } });
  render(<Form mode="purchase" amount={600} />);
  expect(save()).toBeDisabled();
  const existing = screen.getByRole("radio", { name: /残り600円/ });
  fireEvent.click(existing);
  expect(save()).toHaveTextContent('["receipt"]');
  fireEvent.click(screen.getByLabelText(/登録元不明/));
  expect(existing).not.toBeChecked();
  expect(save()).toHaveTextContent('["legacy"]');
});

it("一部を割り当てたレシートに別の購入を足しても、表示と確定後の超過額が一致する", () => {
  const day = [{ ...partial, amount: 450 }, bread];
  const data = { expenses: { "2026-12": day } };
  saveBudgetData(data);
  render(<Form mode="receipt" amount={450} />);
  fireEvent.click(screen.getByLabelText(/パン/));
  const next = applyReceipt(
    data,
    { date, amount: 450, categoryId: "" },
    { date, day, ids: ["receipt", "bread"] },
  );
  const [saved] = next.expenses["2026-12"];
  expect(remainingYen(saved)).toBe(BigInt(-50));
  expect(screen.getByText(/50円多/)).toHaveTextContent("450円");
});

it("購入時のレシート候補表示で買い物履歴を読み直さない", () => {
  saveBudgetData({ expenses: { "2026-12": [receipt] } });
  const read = jest.spyOn(Storage.prototype, "getItem");
  try {
    render(<Form mode="purchase" amount={800} />);
    expect(screen.getByRole("radio", { name: /レシート/ })).toBeChecked();
    expect(read).not.toHaveBeenCalledWith(
      getUserScopedKey("shopping-items", "a"),
    );
  } finally {
    read.mockRestore();
  }
});
