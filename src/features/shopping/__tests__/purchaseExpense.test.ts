import {
  getLocalChangeGeneration,
  getUserScopedKey,
  setCurrentUserId,
  LOCAL_DATA_UPDATED_AT_EVENT,
} from "@/lib/storage/core";
import {
  deleteExpense,
  getMonthlyExpenses,
  getMonthlyTotalExpense,
  saveBudgetCategories,
  saveBudgetData,
  updateExpense,
} from "@/features/budget/storage";
import {
  remainingYen,
  type ExpenseReview,
} from "@/features/budget/checkout/matching";
import {
  date,
  receipt,
  milk,
  manual,
} from "@/features/budget/checkout/__fixtures__/expenses";
import { purchase, regular } from "../__fixtures__/shopping";
import { recordPurchase, correctPurchase, undoLatest } from "../purchases";
import {
  commitShopping,
  saveShoppingItems,
  readShoppingItems,
  readPurchaseNames,
  SHOPPING_UPDATED_EVENT,
} from "../storage";
import texts from "../locales/ja.json";
import type { PurchasePayment } from "../purchaseExpense";

const month = "2026-12";
const category = { id: "food", name: "食品", createdAt: receipt.createdAt };
const first = { ...regular, purchases: [] };
const current = () => readShoppingItems()[0];
const rows = () => getMonthlyExpenses(month);
const review = (ids: string[] = []): ExpenseReview => ({
  date,
  day: rows(),
  ids,
});
const save = (next: typeof regular, payment: PurchasePayment) =>
  commitShopping("a", { original: current(), next, payment });
function add(
  amount: number | null,
  ids: string[] = [],
  selected?: typeof category,
) {
  const item = current();
  const next = recordPurchase(item, { product: "", store: "", date, amount });
  const purchaseId = next.purchases[0].id;
  save(
    next,
    amount
      ? { kind: "post", purchaseId, review: review(ids), category: selected }
      : { kind: "pending", purchaseId },
  );
  return purchaseId;
}
function correct(amount: number | null, ids: string[] = []) {
  const item = current();
  const original = item.purchases[0];
  const next = correctPurchase(item, original.id, {
    amount,
    store: "スーパー",
  });
  const purchaseId = original.id;
  if (original.budget === "pending" && amount)
    save(next, { kind: "post", purchaseId, review: review(ids) });
  else save(next, { kind: "adjust", purchaseId, review: review() });
}
function undo() {
  const item = current();
  save(undoLatest(item), {
    kind: "adjust",
    purchaseId: item.purchases[0].id,
    review: review(),
  });
}
beforeEach(() => {
  localStorage.clear();
  setCurrentUserId("a");
  saveBudgetCategories([category]);
  saveShoppingItems([first]);
});
afterEach(() => {
  jest.restoreAllMocks();
  setCurrentUserId(null);
  localStorage.clear();
});
it("購入日のみ任意カテゴリで計上し、同日同額の別購入と区別して更新・取り消す", () => {
  const p = add(200, [], category);
  expect(rows()[0]).toMatchObject({
    date,
    amount: 200,
    categoryId: "food",
    origin: "shopping",
    purchaseLinks: [{ purchaseId: p, date, amount: 200 }],
  });
  const previous = rows()[0];
  const another = add(200);
  const expenseId = rows()[1].id;
  expect(another).not.toEqual(p);
  expect(getMonthlyTotalExpense(month)).toBe(400);
  correct(250);
  expect(rows()).toEqual([
    previous,
    expect.objectContaining({
      id: expenseId,
      amount: 250,
      purchaseLinks: [{ purchaseId: another, date, amount: 250 }],
    }),
  ]);
  expect(rows()[1].categoryId).toBeUndefined();
  undo();
  expect(rows()).toEqual([previous]);
  expect(current().purchases[0].id).toBe(p);
  undo();
  expect(rows()).toEqual([]);
  expect(current().schedule).toEqual(first.schedule);
});
it.each([null, 0])(
  "未入力・0円 %p は後から正の金額を入れたときだけ計上する",
  (initial) => {
    const id = add(initial);
    expect(rows()).toEqual([]);
    expect(current().purchases[0]).toMatchObject({
      amount: initial,
      budget: "pending",
    });
    correct(200);
    expect(getMonthlyTotalExpense(month)).toBe(200);
    expect(current().purchases[0]).toMatchObject({ id, budget: "posted" });
    correct(initial);
    expect(rows()).toHaveLength(0);
    expect(current().purchases[0].budget).toBe("pending");
    correct(300);
    expect(rows()).toHaveLength(1);
    expect(getMonthlyTotalExpense(month)).toBe(300);
  },
);
it("旧購入の訂正や取り消し、家計簿を削除した後の訂正で計上しない", () => {
  saveShoppingItems([regular]);
  commitShopping("a", {
    original: regular,
    next: correctPurchase(regular, purchase.id, {
      amount: 250,
      store: "新しい店",
    }),
  });
  expect(current().purchases[0].budget).toBeUndefined();
  commitShopping("a", { original: current(), next: undoLatest(current()) });
  expect(rows()).toEqual([]);
  add(200);
  deleteExpense(month, rows()[0].id);
  correct(400);
  expect(rows()).toEqual([]);
  undo();
  expect(rows()).toEqual([]);
});
it.each([null, 0, "undo"] as const)(
  "レシート内で割当だけを訂正し、%s で対象だけ外す",
  (action) => {
    const base = {
      ...receipt,
      categoryId: "receipt-category",
      purchaseLinks: milk.purchaseLinks,
    };
    saveBudgetData({ expenses: { [month]: [base, manual] } });
    const id = add(300, [receipt.id], category);
    expect(rows()).toHaveLength(2);
    expect(remainingYen(rows()[0])).toBe(BigInt(300));
    correct(400);
    expect(rows()[0]).toMatchObject({
      amount: 800,
      categoryId: "receipt-category",
      purchaseLinks: [
        ...milk.purchaseLinks!,
        { purchaseId: id, date, amount: 400 },
      ],
    });
    expect(remainingYen(rows()[0])).toBe(BigInt(200));
    if (action === "undo") undo();
    else correct(action);
    expect(rows()).toEqual([base, manual]);
  },
);
it("未入力を訂正して既存レシートに含めた後の品目削除は家計簿に影響しない", () => {
  add(null);
  saveBudgetData({ expenses: { [month]: [receipt] } });
  correct(800, [receipt.id]);
  const saved = rows();
  expect(saved).toHaveLength(1);
  expect(saved[0].origin).toBe("receipt");
  expect(saved[0].categoryId).toBeUndefined();
  expect(remainingYen(saved[0])).toBe(BigInt(0));
  commitShopping("a", { original: current(), next: null });
  expect(rows()).toEqual(saved);
});
it("家計簿で直接変更した金額や、片側だけ復元した古い金額を取り消さない", () => {
  add(200);
  updateExpense(month, rows()[0].id, { amount: 450 });
  undo();
  expect(getMonthlyTotalExpense(month)).toBe(450);
  add(200);
  saveShoppingItems([
    { ...current(), purchases: [{ ...current().purchases[0], amount: 120 }] },
  ]);
  undo();
  expect(getMonthlyTotalExpense(month)).toBe(650);
});
it("項目・会計・選んだカテゴリの差し替えで購入の確定を止める", () => {
  const next = recordPurchase(first, {
    product: "",
    store: "",
    date,
    amount: 200,
  });
  const payment: PurchasePayment = {
    kind: "post",
    purchaseId: next.purchases[0].id,
    review: review(),
    category,
  };
  saveBudgetData({ expenses: { [month]: [receipt] } });
  expect(() => save(next, payment)).toThrow();
  saveBudgetCategories([{ ...category, name: "飲料" }]);
  expect(() => save(next, { ...payment, review: review() })).toThrow();
  expect(current()).toEqual(first);
  expect(rows()).toEqual([receipt]);
});
it("別の日に同じ購入 ID が残っていても重複して登録しない", () => {
  const id = add(0);
  saveBudgetData({
    expenses: {
      "2026-11": [
        {
          ...milk,
          date: "2026-11-01",
          purchaseLinks: [{ purchaseId: id, date: "2026-11-01", amount: 200 }],
        },
      ],
    },
  });
  expect(() => correct(200)).toThrow();
  expect(current().purchases[0].amount).toBe(0);
  expect(rows()).toHaveLength(0);
});
const budgetKey = getUserScopedKey("budget-data", "a");
const shoppingKey = getUserScopedKey("shopping-items", "a");
function blockWrites(fail: (key: string, value: string) => boolean) {
  const write = Storage.prototype.setItem;
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (fail(key, value)) throw new Error("quota");
    write.call(this, key, value);
  });
}
it.each([shoppingKey, budgetKey])(
  "%s に保存できなければ、購入日・予定・支出・世代が変わらず通知しない",
  (key) => {
    const before = readShoppingItems();
    const generation = getLocalChangeGeneration();
    const notified = jest.fn();
    window.addEventListener(SHOPPING_UPDATED_EVENT, notified);
    try {
      blockWrites((k) => k === key);
      expect(() => add(200)).toThrow(texts.error.write);
      expect(notified).not.toHaveBeenCalled();
      expect(readShoppingItems()).toEqual(before);
      expect(getLocalChangeGeneration()).toBe(generation);
      expect(localStorage.getItem(budgetKey)).toBeNull();
    } finally {
      window.removeEventListener(SHOPPING_UPDATED_EVENT, notified);
    }
  },
);
it("利用者が保存途中で変わっても、別人や共通キーに書き込まない", () => {
  const before = localStorage.getItem(shoppingKey);
  blockWrites((k) => {
    if (k === shoppingKey) setCurrentUserId("b");
    return false;
  });
  expect(() => add(200)).toThrow();
  expect(localStorage.getItem(shoppingKey)).toBe(before);
  expect(localStorage.getItem(budgetKey)).toBeNull();
  expect(localStorage.getItem(getUserScopedKey("budget-data", "b"))).toBeNull();
  expect(localStorage.getItem("budget-data")).toBeNull();
});
it("巻き戻しも失敗した場合は部分保存の可能性を知らせ、世代を進めない", () => {
  const generation = getLocalChangeGeneration();
  const before = localStorage.getItem(shoppingKey);
  blockWrites((k, v) => k === budgetKey || (k === shoppingKey && v === before));
  expect(() => add(200)).toThrow(texts.error.partial);
  expect(getLocalChangeGeneration()).toBe(generation);
  expect(rows()).toHaveLength(0);
});
it("保存完了後だけ一度通知し、時刻の保存失敗で再計上させない", () => {
  const observed: number[][] = [];
  const notify = () =>
    observed.push([current().purchases.length, rows().length]);
  window.addEventListener(SHOPPING_UPDATED_EVENT, notify);
  window.addEventListener(LOCAL_DATA_UPDATED_AT_EVENT, notify);
  try {
    add(200);
    expect(observed).toEqual([
      [1, 1],
      [1, 1],
    ]);
    blockWrites((k) => k.endsWith("local-data-updated-at"));
    add(300);
    expect(observed).toEqual([
      [1, 1],
      [1, 1],
      [2, 2],
    ]);
    expect(getMonthlyTotalExpense(month)).toBe(500);
  } finally {
    window.removeEventListener(SHOPPING_UPDATED_EVENT, notify);
    window.removeEventListener(LOCAL_DATA_UPDATED_AT_EVENT, notify);
  }
});
it("買い物履歴に不正な連携状態を保存しない", () => {
  const invalid = {
    ...regular,
    purchases: [{ ...purchase, budget: "wrong" as "posted" }],
  };
  expect(() => saveShoppingItems([invalid])).toThrow(texts.error.invalid);
});

it("別月の差し替えを保存直前に検知し、確認していない内容を持ち込まない", () => {
  const read = Storage.prototype.getItem;
  let reads = 0;
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(function (
    this: Storage,
    key,
  ) {
    if (key === budgetKey && ++reads === 2) {
      return JSON.stringify({
        expenses: { "2026-11": [{ ...manual, date: "2026-11-29" }] },
      });
    }
    return read.call(this, key);
  });
  const next = recordPurchase(first, {
    product: "",
    store: "",
    date,
    amount: 200,
  });
  expect(() =>
    save(next, {
      kind: "post",
      purchaseId: next.purchases[0].id,
      review: { day: [], date, ids: [] },
    }),
  ).toThrow(texts.error.conflict);
  expect(current()).toEqual(first);
  expect(localStorage.getItem(budgetKey)).toBeNull();
});

it("金額待ちの保存は壊れた家計簿を読まず、正の金額に直すときは上書きしない", () => {
  localStorage.setItem(budgetKey, "broken");
  const read = jest.spyOn(Storage.prototype, "getItem");
  add(0);
  expect(read).not.toHaveBeenCalledWith(budgetKey);
  expect(() => correct(100)).toThrow(texts.error.budgetConflict);
  expect(localStorage.getItem(budgetKey)).toBe("broken");
  expect(current().purchases[0].amount).toBe(0);
});

it.each([{ date: "2026-12-02" }, { amount: 300 }])(
  "外部で訂正された単独支出は手動扱いにして取り消しでも残す %j",
  (change) => {
    add(200);
    const [linked] = rows();
    const updated = { ...linked, ...change };
    saveBudgetData({ expenses: { [month]: [updated] } });
    expect(rows()[0].origin).toBe("manual");
    expect(rows()[0].purchaseLinks).toBeUndefined();
    const item = current();
    save(undoLatest(item), {
      kind: "adjust",
      purchaseId: item.purchases[0].id,
      review: { date, day: rows().filter((e) => e.date === date), ids: [] },
    });
    expect(rows()).toHaveLength(1);
    expect(rows()[0].amount).toBe(updated.amount);
  },
);

it.each([{ date: "2026-12-02" }, { amount: 300 }])(
  "外部訂正後に家計簿で元の値に戻しても関連を復活させない %j",
  (change) => {
    add(200);
    const [linked] = rows();
    saveBudgetData({ expenses: { [month]: [{ ...linked, ...change }] } });
    updateExpense(month, linked.id, { amount: 200, date });
    expect(rows()[0].origin).toBe("manual");
    expect(rows()[0].purchaseLinks).toBeUndefined();
    undo();
    expect(rows()).toHaveLength(1);
    expect(getMonthlyTotalExpense(month)).toBe(200);
  },
);

it("レシートの表示に使う品名は一致する単独購入だけから取り、履歴を読めない場合は伏せる", () => {
  add(200);
  const [expense] = rows();
  expect(readPurchaseNames([expense, receipt])).toEqual(
    new Map([[expense.id, first.name]]),
  );
  expect(
    readPurchaseNames([
      { ...expense, amount: 300 },
      { ...receipt, purchaseLinks: expense.purchaseLinks },
    ]).size,
  ).toBe(0);
  expect(readPurchaseNames([{ ...expense, date: "2026-12-03" }]).size).toBe(0);
  localStorage.setItem(shoppingKey, "broken");
  expect(readPurchaseNames([expense]).size).toBe(0);
});
it("レシートにまとめる単独購入がなければ品名を読まない", () => {
  const read = jest.spyOn(Storage.prototype, "getItem");
  expect(readPurchaseNames([receipt, manual]).size).toBe(0);
  expect(read).not.toHaveBeenCalledWith(shoppingKey);
});
