import { normalizeCategoryName } from "@/lib/normalizeCategoryName";
import type { BudgetItem } from "./budgetItemMutations";

export type ConfirmDelete = (message: string) => boolean;
export type ItemState<T> = { items: T[]; persist: (next: T[]) => void };
export type CreateItemParams<T> = ItemState<T> & {
  nameInput: string;
  amount: number;
};
export type UpdateItemParams<T> = ItemState<T> & {
  itemId: string;
  name: string;
  amount: number;
};
export type DeleteItemParams<T> = ItemState<T> & {
  item: T;
  message: string;
  confirmDelete?: ConfirmDelete;
};

export const persistAddedItem = <T>(
  { items, persist }: ItemState<T>,
  next: T[],
) => {
  if (next === items) return null;
  persist(next);
  return next;
};

// 同じ更新前配列から別々に保存すると、一方の変更が失われるため一括で反映する。
export const updateItemAndPersist = <T extends BudgetItem>(
  { items, itemId, name, amount, persist }: UpdateItemParams<T>,
  update: (items: T[], itemId: string, name: string, amount: number) => T[],
) => {
  const normalized = normalizeCategoryName(name);
  if (!normalized) return null;
  const current = items.find((item) => item.id === itemId);
  if (!current || (current.name === normalized && current.amount === amount))
    return null;
  const next = update(items, itemId, normalized, amount);
  persist(next);
  return next;
};

export const deleteItemAndPersist = <T extends BudgetItem>(
  {
    items,
    item,
    message,
    persist,
    confirmDelete = window.confirm,
  }: DeleteItemParams<T>,
  remove: (items: T[], itemId: string) => T[],
) => {
  if (!confirmDelete(message)) return null;
  const next = remove(items, item.id);
  persist(next);
  return next;
};
