import { createExpenseCategories } from "../../__tests__/budgetFixtures";
import { parseYen, toReceiptDraft } from "../receiptDraft";

const categories = createExpenseCategories();
const receipt = { date: "2024-02-29", amount: 2400, categoryIndex: 2 };

it("送信時の並びからカテゴリ番号を復元する", () => {
  expect(toReceiptDraft(receipt, [...categories].reverse())).toEqual({
    date: "2024-02-29",
    amount: "2400",
    categoryId: "cat-lunch",
  });
});

it.each([0, -1, 1.5, 3, "1", null])(
  "対象外のカテゴリ番号 %p でも有効な日付と金額は残す",
  (categoryIndex) => {
    expect(toReceiptDraft({ ...receipt, categoryIndex }, categories)).toEqual({
      date: "2024-02-29",
      amount: "2400",
      categoryId: "",
    });
  },
);

it("レシートでなければ下書きを返さない", () => {
  expect(toReceiptDraft(null, categories)).toBeNull();
});

it.each([undefined, false, "", [], {}, { date: null, amount: null }])(
  "破損した応答 %p を未分類として受け付けない",
  (data) => {
    expect(() => toReceiptDraft(data, categories)).toThrow(
      "Invalid receipt response",
    );
  },
);

it.each([
  ["2025-02-29", 0, 4],
  ["2026-04-31", 12.9, -1],
  ["0001-01-01", -1, 0],
  ["2026-06-40", "400", "1"],
  [null, null, 0],
])("不明・不正な項目を空欄にする %#", (date, amount, categoryIndex) => {
  expect(toReceiptDraft({ date, amount, categoryIndex }, categories)).toEqual({
    date: "",
    amount: "",
    categoryId: "",
  });
});

it.each(["", "0", "1.2", "1e4", "1円", "-15", "9007199254740992"])(
  "整数円以外は保存しない %s",
  (value) => {
    expect(parseYen(value)).toBeNull();
  },
);
it("数字だけの正の金額を許可する", () => {
  expect(parseYen("01280")).toBe(1280);
});
