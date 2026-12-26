import {
  getCurrentUserId,
  getUserScopedKey,
  setStorageItem,
} from "@/lib/storage/core";
import { STORAGE_KEY_SHOPPING } from "./storageKeys";
import texts from "./locales/ja.json";
import type { ShoppingItem } from "./types";
import { isShoppingList } from "./validation";

export const SHOPPING_UPDATED_EVENT = "shopping-items-changed";

export class ShoppingError extends Error {
  constructor(readonly reason: "conflict" | "read" | "write" | "invalid") {
    super(texts.error[reason]);
  }
}

// 未保存の null と読み取り失敗を区別し、空配列での上書きを防ぐ。
export function shoppingSnapshot() {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(getUserScopedKey(STORAGE_KEY_SHOPPING));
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

export function saveShoppingItems(items: ShoppingItem[]): void {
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
  window.dispatchEvent(new Event(SHOPPING_UPDATED_EVENT));
}

export type ShoppingChange =
  | { add: ShoppingItem[] }
  | { original: ShoppingItem; next: ShoppingItem | null };

export function commitShopping(
  uid: string | null,
  change: ShoppingChange,
): void {
  if (!uid || uid !== getCurrentUserId()) throw new ShoppingError("conflict");
  const items = readShoppingItems();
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
  if (next) items[index] = { ...next, updatedAt: Date.now() };
  else items.splice(index, 1);
  saveShoppingItems(items);
}
