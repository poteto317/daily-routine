import { createExpenseCategories } from "../../__tests__/budgetFixtures";
import { addExpense, getBudgetCategories } from "../../storage";
import { saveReceiptExpense } from "../saveReceiptExpense";

jest.mock("../../storage", () => ({
  addExpense: jest.fn(),
  getBudgetCategories: jest.fn(),
}));
const original = createExpenseCategories();
const payment = { date: "2026-10-03", amount: 480, categoryId: original[0].id };
const save = (isCurrent = true) =>
  saveReceiptExpense(payment, original, () => isCurrent);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getBudgetCategories).mockReturnValue(original);
  jest.mocked(addExpense).mockReturnValue(true);
});

it("保存先が切り替わったらカテゴリも読み出さない", () => {
  expect(save(false)).toEqual({ type: "account" });
  expect(getBudgetCategories).not.toHaveBeenCalled();
  expect(addExpense).not.toHaveBeenCalled();
});

it.each([
  [],
  [{ ...original[0], name: "外食" }],
  [{ ...original[0], id: "different" }],
])("削除・改名・同名の別カテゴリでは再選択を求める %#", (...latest) => {
  jest.mocked(getBudgetCategories).mockReturnValue(latest);
  expect(save()).toEqual({ type: "categoryChanged", categories: latest });
  expect(addExpense).not.toHaveBeenCalled();
});

it("並べ替えられても同じ ID と名称なら登録する", () => {
  jest.mocked(getBudgetCategories).mockReturnValue([...original].reverse());
  expect(save()).toEqual({ type: "saved" });
  expect(addExpense).toHaveBeenCalledWith(
    payment.date,
    payment.amount,
    payment.categoryId,
  );
});

it("未分類はカテゴリを保存せず、書き込み失敗を区別する", () => {
  jest.mocked(addExpense).mockReturnValue(false);
  expect(
    saveReceiptExpense({ ...payment, categoryId: "" }, original, () => true),
  ).toEqual({ type: "saveFailed" });
  expect(addExpense).toHaveBeenCalledWith(
    payment.date,
    payment.amount,
    undefined,
  );
});
