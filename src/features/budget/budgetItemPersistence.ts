import {
  deleteCategoryAndPersist,
  type DeleteCategoryParams,
} from "@/lib/categoryPersistence";
import { normalizeCategoryName } from "@/lib/normalizeCategoryName";
import type { BudgetItem } from "./budgetItemMutations";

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
export type DeleteItemParams<T> = ItemState<T> &
  Pick<DeleteCategoryParams<T>, "storageKey" | "message" | "onRestored"> & {
    item: T;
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
  { items, item, ...rest }: DeleteItemParams<T>,
  remove: (items: T[], itemId: string) => T[],
) =>
  deleteCategoryAndPersist(
    { categories: items, category: item, ...rest },
    remove,
  );
