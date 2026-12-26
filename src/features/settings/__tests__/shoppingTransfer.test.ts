import { getBudgetData, saveBudgetData } from "@/features/budget/storageData";
import { row } from "@/features/budget/checkout/__fixtures__/expenses";
import {
  getCurrentUserId,
  setCurrentUserId,
  getUserScopedKey,
} from "@/lib/storage/core";
import { runImportTransfer } from "../state/dataTransferStateActions";
import { regular } from "@/features/shopping/__fixtures__/shopping";
import {
  readShoppingItems,
  saveShoppingItems,
} from "@/features/shopping/storage";
import { EMPTY_TRANSFER_OPTIONS } from "../state/constants";
import {
  createExportData,
  getSelectedTypeLabels,
  importSelectedData,
} from "../state/dataTransferHelpers";
const options = { ...EMPTY_TRANSFER_OPTIONS, shoppingList: true };
beforeEach(() => {
  setCurrentUserId("user-1");
  jest.useFakeTimers({ now: new Date("2024-12-31T15:00:00Z") });
});
afterEach(() => {
  setCurrentUserId(null);
  jest.useRealTimers();
  localStorage.clear();
});

it("買い物だけを書き出し、今日の購入額、未来の予定、候補を復元する", () => {
  saveShoppingItems([regular]);
  expect(getSelectedTypeLabels(options)).toEqual(["買い物リスト"]);
  const data = createExportData(options);
  expect(data.shoppingItems).toEqual([regular]);
  expect(data).not.toHaveProperty("todoLists");
  importSelectedData({ shoppingItems: [] }, options);
  expect(readShoppingItems()).toEqual([]);
  importSelectedData(JSON.parse(JSON.stringify(data)), options);
  importSelectedData({}, options);
  expect(readShoppingItems()).toEqual([regular]);
});
it.each(
  [
    null,
    [
      {
        ...regular,
        purchases: [{ ...regular.purchases[0], date: "2025-01-02" }],
      },
    ],
    [regular, regular],
    [
      {
        ...regular,
        offers: [{ ...regular.offers[0], url: "javascript:alert(0)" }],
      },
    ],
  ].map((shoppingItems) => ({ shoppingItems })),
)("不正な配列を他の機能の復元前に検出する %#", ({ shoppingItems }) => {
  localStorage.setItem(getUserScopedKey("daily-routines"), "[1]");
  expect(() =>
    importSelectedData(
      { routines: [], shoppingItems },
      { ...options, routines: true },
    ),
  ).toThrow();
  expect(localStorage.getItem(getUserScopedKey("daily-routines"))).toBe("[1]");
});

it.each(["user-2", null])(
  "JSONを読んでいる間に利用者が %s に変わったら復元しない",
  async (next) => {
    const confirmFn = jest.fn(() => true);
    const pending = runImportTransfer({
      file: {
        text: async () =>
          JSON.stringify({ shoppingItems: [regular], routines: [] }),
      },
      importOptions: { ...options, routines: true },
      alertNoSelectionMessage: "未選択",
      buildConfirmImportMessage: (types) => types.join("、"),
      getSelectedTypeLabels,
      importSelectedData,
      confirmFn,
    });
    setCurrentUserId(next);
    await expect(pending).resolves.toMatchObject({
      status: "error",
      shouldReload: false,
      shouldClearInput: true,
    });
    expect(getCurrentUserId()).toBe(next);
    expect(confirmFn).not.toHaveBeenCalled();
    for (const key of ["shopping-items", "daily-routines"]) {
      expect(localStorage.getItem(key)).toBeNull();
      expect(localStorage.getItem(getUserScopedKey(key, "user-2"))).toBeNull();
    }
  },
);

it("利用者が未確定のとき買い物を含む復元で共通キーに書き込まない", () => {
  setCurrentUserId(null);
  expect(() =>
    importSelectedData(
      { routines: [], shoppingItems: [regular] },
      { ...options, routines: true },
    ),
  ).toThrow();
  expect(localStorage.getItem("daily-routines")).toBeNull();
  expect(localStorage.getItem("shopping-items")).toBeNull();
});

it("JSONの書き出しと復元後もレシートの合計と購入の関連を維持し、別の支出を作らない", () => {
  const purchase = { ...regular.purchases[0], budget: "posted" as const };
  const item = { ...regular, purchases: [purchase] };
  const expense = {
    ...row("linked", 500, "receipt"),
    date: purchase.date,
    purchaseLinks: [
      {
        purchaseId: purchase.id,
        date: purchase.date,
        amount: purchase.amount!,
      },
    ],
  };
  const original = { expenses: { "2025-01": [expense] } };
  saveBudgetData(original);
  saveShoppingItems([item]);
  const both = { ...options, budget: true };
  const data = createExportData(both);
  importSelectedData({ shoppingItems: [], budgetData: { expenses: {} } }, both);
  importSelectedData(JSON.parse(JSON.stringify(data)), both);
  expect(readShoppingItems()).toEqual([item]);
  expect(getBudgetData()).toEqual(original);
});
