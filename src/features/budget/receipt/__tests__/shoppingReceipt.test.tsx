import { fireEvent, render, screen } from "@testing-library/react";
import { setCurrentUserId } from "@/lib/storage/core";
import { ShoppingPage } from "@/features/shopping/ShoppingPage";
import { readShoppingItems } from "@/features/shopping/storage";
import { ReceiptConfirmation } from "../ReceiptConfirmation";
import { getMonthlyExpenses, saveBudgetCategories } from "../../storage";

const day = "2026-12-01";
const categories = [
  { id: "cat", name: "食費", createdAt: "2026-11-01T00:00:00Z" },
];
const rows = () => getMonthlyExpenses("2026-12");
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const input = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function buy(name: string, amount: number, choose?: RegExp) {
  const view = render(<ShoppingPage />);
  click("追加");
  input("品名", name);
  click("追加する");
  click("買った");
  input("購入金額（円）", String(amount));
  if (choose) fireEvent.click(screen.getByRole("radio", { name: choose }));
  click("購入を記録");
  expect(screen.queryByLabelText("購入金額（円）")).toBeNull();
  view.unmount();
}
function scan(amount: number, products: string[] = []) {
  const saved = jest.fn();
  const view = render(
    <ReceiptConfirmation
      draft={{ date: day, amount: String(amount), categoryId: "cat" }}
      categories={categories}
      image="QUJD"
      isCurrent={() => true}
      onAccountChange={jest.fn()}
      onSaved={saved}
      onCancel={jest.fn()}
    />,
  );
  for (const name of products)
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(name) }));
  click("この内容で登録");
  expect(saved).toHaveBeenCalledTimes(1);
  view.unmount();
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(day + "T12:00:00+09:00") });
  localStorage.clear();
  setCurrentUserId("link");
  saveBudgetCategories(categories);
});
afterEach(() => {
  jest.useRealTimers();
  setCurrentUserId(null);
  localStorage.clear();
});

it.each(["shopping", "receipt"])(
  "同日同額1件は追加操作なしで支出1件になり、再撮影でも増えない（%sが先）",
  (first) => {
    if (first === "receipt") scan(200);
    buy("牛乳", 200);
    if (first === "shopping") scan(200);
    const id = readShoppingItems()[0].purchases[0].id;
    expect(rows()).toEqual([
      expect.objectContaining({
        date: day,
        categoryId: "cat",
        origin: "receipt",
        amount: 200,
        purchaseLinks: [{ purchaseId: id, date: day, amount: 200 }],
      }),
    ]);
    const previous = rows();
    scan(200);
    expect(rows()).toEqual(previous);
  },
);
it("2品をまとめ、後から残りの品を同じレシートに含める。使い切った後の購入は独立する", () => {
  buy("牛乳", 200);
  buy("パン", 300);
  expect(rows().map((e) => e.amount)).toEqual([200, 300]);
  scan(800, ["牛乳", "パン"]);
  expect(rows()).toHaveLength(1);
  expect(rows()[0].purchaseLinks).toHaveLength(2);
  buy("お茶", 300, /残り300円/);
  expect(rows()).toHaveLength(1);
  expect(rows()[0].purchaseLinks).toHaveLength(3);
  buy("別のお店の買い物", 800);
  expect(rows().map((e) => e.amount)).toEqual([800, 800]);
});
