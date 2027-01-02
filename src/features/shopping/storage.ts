import {
  getCurrentUserId,
  getUserScopedKey,
  setStorageItem,
  markLocalDataChanged,
  withSyncBatch,
} from "@/lib/storage/core";
import type { BudgetData, Expense } from "@/types/routine";
import { budgetSnapshot, saveBudgetData } from "@/features/budget/storageData";
import { parseCheckoutBudget } from "@/features/budget/checkout/snapshot";
import { readCheckoutCategories } from "@/features/budget/checkout/categories";
import { CheckoutConflict } from "@/features/budget/checkout/matching";
import {
  preparePurchaseExpense,
  type PurchasePayment,
} from "./purchaseExpense";
import { STORAGE_KEY_SHOPPING } from "./storageKeys";
import texts from "./locales/ja.json";
import type { ShoppingItem } from "./types";
import { isShoppingList } from "./validation";

export const SHOPPING_UPDATED_EVENT = "shopping-items-changed";

export class ShoppingError extends Error {
  constructor(readonly reason: keyof typeof texts.error) {
    super(texts.error[reason]);
  }
}

// 未保存の null と読み取り失敗を区別し、空配列での上書きを防ぐ。
export function shoppingSnapshot(uid = getCurrentUserId()) {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(getUserScopedKey(STORAGE_KEY_SHOPPING, uid));
  } catch {
    return undefined;
  }
}

export function parseShopping(
  raw: string | null | undefined,
): ShoppingItem[] | null {
  if (raw === null) return [];
  if (raw === undefined) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isShoppingList(value) ? value : null;
  } catch {
    return null;
  }
}

export function readShoppingItems(): ShoppingItem[] {
  const items = parseShopping(shoppingSnapshot());
  if (!items) throw new ShoppingError("read");
  return items;
}

/** レシートに含められる単独支出のうち、購入履歴と一致するものだけ品名を返す。 */
export function readPurchaseNames(day: Expense[]): Map<string, string> {
  const names = new Map<string, string>();
  const wanted = new Map<string, Expense>();
  for (const expense of day) {
    const link = expense.purchaseLinks?.[0];
    if (expense.origin === "shopping" && link)
      wanted.set(link.purchaseId, expense);
  }
  if (!wanted.size) return names;
  for (const item of parseShopping(shoppingSnapshot()) ?? []) {
    for (const purchase of item.purchases) {
      const expense = wanted.get(purchase.id);
      if (
        purchase.budget === "posted" &&
        expense?.date === purchase.date &&
        expense.amount === purchase.amount
      )
        names.set(expense.id, purchase.name);
    }
  }
  return names;
}

function writeItems(items: ShoppingItem[]): void {
  if (!isShoppingList(items)) throw new ShoppingError("invalid");
  if (!getCurrentUserId()) {
    // 利用者が未確定なら空の同期データでも共通キーを作らない。
    if (items.length === 0) return;
    throw new ShoppingError("conflict");
  }
  if (
    !setStorageItem(STORAGE_KEY_SHOPPING, items) &&
    shoppingSnapshot() !== JSON.stringify(items)
  ) {
    throw new ShoppingError("write");
  }
}

export function notifyShopping() {
  window.dispatchEvent(new Event(SHOPPING_UPDATED_EVENT));
}

export function saveShoppingItems(items: ShoppingItem[]): void {
  writeItems(items);
  if (getCurrentUserId()) notifyShopping();
}

type Before = { shopping: string | null; budget: string | null };
function saveTogether(
  uid: string,
  items: ShoppingItem[],
  budget: BudgetData,
  before: Before,
) {
  const unchanged = () =>
    shoppingSnapshot(uid) === before.shopping &&
    budgetSnapshot(uid) === before.budget;
  if (!unchanged() || uid !== getCurrentUserId())
    throw new ShoppingError("conflict");
  try {
    // 復元と同じ巻き戻しを使い、途中経過で画面や同期を更新しない。
    withSyncBatch(() => {
      writeItems(items);
      if (!saveBudgetData(budget)) throw new ShoppingError("write");
    }, "restore");
  } catch {
    if (!unchanged()) {
      notifyShopping();
      throw new ShoppingError("partial");
    }
    throw new ShoppingError("write");
  }
  markLocalDataChanged();
  notifyShopping();
}

export type ShoppingChange =
  | { add: ShoppingItem[] }
  | {
      original: ShoppingItem;
      next: ShoppingItem | null;
      payment?: PurchasePayment;
    };

export function commitShopping(
  uid: string | null,
  change: ShoppingChange,
): void {
  if (!uid || uid !== getCurrentUserId()) throw new ShoppingError("conflict");
  const raw = shoppingSnapshot(uid);
  const items = parseShopping(raw);
  if (raw === undefined || !items) throw new ShoppingError("read");
  if ("add" in change) {
    saveShoppingItems([...change.add, ...items]);
    return;
  }
  const { original, next } = change;
  const index = items.findIndex((item) => item.id === original.id);
  if (
    index < 0 ||
    JSON.stringify(original) !== JSON.stringify(items[index]) ||
    (next && next.id !== original.id)
  ) {
    throw new ShoppingError("conflict");
  }
  if (next && change.payment) {
    const payment = change.payment;
    const previous = payment.kind === "pending" ? null : budgetSnapshot(uid);
    if (previous === undefined) throw new ShoppingError("budgetConflict");
    try {
      const budget =
        payment.kind === "pending" ? null : parseCheckoutBudget(previous);
      const result = preparePurchaseExpense(
        original,
        next,
        payment,
        budget,
        payment.kind === "post" ? readCheckoutCategories() : [],
      );
      items[index] = { ...result.item, updatedAt: Date.now() };
      if (result.budget)
        return saveTogether(uid, items, result.budget, {
          shopping: raw,
          budget: previous,
        });
    } catch (error) {
      if (error instanceof CheckoutConflict)
        throw new ShoppingError("budgetConflict");
      throw error;
    }
  } else if (next) items[index] = { ...next, updatedAt: Date.now() };
  else items.splice(index, 1);
  if (uid !== getCurrentUserId()) throw new ShoppingError("conflict");
  saveShoppingItems(items);
}
