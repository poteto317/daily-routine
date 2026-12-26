import { setCurrentUserId, getUserScopedKey } from "@/lib/storage/core";
import { createExpenseCategories } from "../../__tests__/budgetFixtures";
import { getMonthlyExpenses, saveBudgetCategories } from "../../storage";
import * as data from "../../storageData";
import * as categoryStorage from "../../storageCategories";
import { saveReceiptExpense } from "../saveReceiptExpense";

const original = createExpenseCategories();
const payment = { date: "2026-10-03", amount: 480, categoryId: original[0].id };
const review = { date: payment.date, day: [], ids: [] };
const save = (isCurrent = true) =>
  saveReceiptExpense(payment, original, () => isCurrent, review);

beforeEach(() => {
  localStorage.clear();
  setCurrentUserId("a");
  saveBudgetCategories(original);
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
  setCurrentUserId(null);
});

it("保存先が切り替わったらカテゴリも読み出さない", () => {
  const read = jest.spyOn(categoryStorage, "getBudgetCategories");
  expect(save(false)).toEqual({ type: "account" });
  expect(read).not.toHaveBeenCalled();
  expect(getMonthlyExpenses("2026-10")).toEqual([]);
});
it.each([
  [],
  [{ ...original[0], name: "外食" }],
  [{ ...original[0], id: "another" }],
])("削除、改名、同名の別カテゴリは再選択する %#", (...latest) => {
  saveBudgetCategories(latest);
  expect(save()).toEqual({ type: "categoryChanged", categories: latest });
  expect(getMonthlyExpenses("2026-10")).toEqual([]);
});
it("並び順が変わってもIDと名称が同じなら1件をレシートとして保存する", () => {
  saveBudgetCategories([...original].reverse());
  expect(save()).toEqual({ type: "saved" });
  expect(getMonthlyExpenses("2026-10")).toEqual([
    expect.objectContaining({ ...payment, origin: "receipt" }),
  ]);
});
it("未分類、書き込み失敗、更新通知だけの失敗を区別する", () => {
  const persist = data.saveBudgetData;
  const attempt = () =>
    saveReceiptExpense(
      { ...payment, categoryId: "" },
      original,
      () => true,
      review,
    );
  jest
    .spyOn(data, "saveBudgetData")
    .mockReturnValueOnce(false)
    .mockImplementationOnce((next) => {
      persist(next);
      return false;
    });
  expect(attempt()).toEqual({ type: "saveFailed" });
  expect(attempt()).toEqual({ type: "saved" });
  const rows = getMonthlyExpenses("2026-10");
  expect(rows).toHaveLength(1);
  expect(rows[0].categoryId).toBeUndefined();
});
it("破損した家計簿を新しい1件で上書きしない", () => {
  const key = getUserScopedKey("budget-data");
  localStorage.setItem(key, "null");
  expect(save()).toEqual({ type: "changed" });
  expect(localStorage.getItem(key)).toBe("null");
});

it("重複したカテゴリIDが後から復元された場合は未分類か他の候補を選び直す", () => {
  saveBudgetCategories([...original, { ...original[0], name: "別の名前" }]);
  expect(save()).toEqual({
    type: "categoryChanged",
    categories: [original[1]],
  });
  expect(getMonthlyExpenses("2026-10")).toEqual([]);
});
