import { setCurrentUserId, getUserScopedKey } from "@/lib/storage/core";
import { saveBudgetData } from "../../storageData";
import { STORAGE_KEY_BUDGET } from "../../storageKeys";
import { readCheckoutBudget, expensesOn, confirmedBudget } from "../snapshot";
import {
  date,
  milk,
  receipt,
  partial,
  manual,
  row,
} from "../__fixtures__/expenses";
const key = getUserScopedKey(STORAGE_KEY_BUDGET, "a");
const review = { day: [milk], date, ids: [milk.id] };
beforeEach(() => {
  setCurrentUserId("a");
  localStorage.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
  setCurrentUserId(null);
  localStorage.clear();
});
it("未保存と読み取り不能、利用者未確定を区別する", () => {
  expect(readCheckoutBudget()).toEqual({ expenses: {} });
  setCurrentUserId(null);
  expect(readCheckoutBudget()).toBeNull();
  setCurrentUserId("a");
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("read");
  });
  expect(readCheckoutBudget()).toBeNull();
  expect(() =>
    confirmedBudget({ ...review, day: [], ids: [] }, readCheckoutBudget()),
  ).toThrow();
});
it.each([
  "",
  "broken",
  "null",
  "[]",
  "{}",
  '{"expenses":null}',
  ...[
    {},
    [null],
    [milk, milk],
    [{ ...milk, amount: null }],
    [{ ...milk, date: "2026-11-30" }],
    [{ ...milk, purchaseLinks: [] }],
    [milk, partial],
    [{ ...receipt, purchaseLinks: [{ purchaseId: "p", date, amount: -1 }] }],
    [
      {
        ...receipt,
        purchaseLinks: [{ purchaseId: "p", date: "2026-02-29", amount: 1 }],
      },
    ],
    [{ ...manual, purchaseLinks: milk.purchaseLinks }],
    [{ ...receipt, purchaseLinks: "broken" }],
  ].map((rows) => JSON.stringify({ expenses: { "2026-12": rows } })),
])("破損した家計簿や重複した関連から登録を始めない %#", (raw) => {
  localStorage.setItem(key, raw);
  expect(readCheckoutBudget()).toBeNull();
  expect(localStorage.getItem(key)).toBe(raw);
});
it("他の日の最新情報と旧形式の小数を保持し、当日分の追加や同額の入れ替えを検出する", () => {
  const yesterday = { ...row("other", 1200.5), date: "2026-11-30" };
  const data = {
    expenses: {
      "2026-11": [yesterday],
      "2026-12": [milk, { ...manual, date: "2026-12-29" }],
    },
  };
  saveBudgetData(data);
  expect(expensesOn(data, date)).toEqual([milk]);
  expect(confirmedBudget(review, readCheckoutBudget())).toEqual(data);
  for (const day of [
    [milk, receipt],
    [{ ...milk, id: "new" }],
    [{ ...milk, categoryId: "new" }],
    [],
  ]) {
    saveBudgetData({ expenses: { "2026-12": day } });
    expect(() => confirmedBudget(review, readCheckoutBudget())).toThrow();
  }
});
