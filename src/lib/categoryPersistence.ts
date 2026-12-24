import { normalizeCategoryName } from "./normalizeCategoryName";

export type ConfirmDelete = (message: string) => boolean;

type CategoryState<T> = {
  categories: T[];
  persist: (categories: T[]) => void;
};

export type RenameCategoryParams<T> = CategoryState<T> & {
  categoryId: string;
  name: string;
};

export type DeleteCategoryParams<T> = CategoryState<T> & {
  category: T;
  message: string;
  confirmDelete?: ConfirmDelete;
};

export const persistIfChanged = <T>(
  previous: T[],
  next: T[],
  persist: (categories: T[]) => void,
): T[] | null => {
  if (next === previous) return null;
  persist(next);
  return next;
};

export const renameCategoryAndPersist = <
  T extends { id: string; name: string },
>(
  { categories, categoryId, name, persist }: RenameCategoryParams<T>,
  rename: (categories: T[], categoryId: string, name: string) => T[],
): T[] | null => {
  const normalized = normalizeCategoryName(name);
  if (!normalized) return null;

  const current = categories.find((category) => category.id === categoryId);
  if (!current || current.name === normalized) return null;

  const next = rename(categories, categoryId, normalized);
  persist(next);
  return next;
};

export const deleteCategoryAndPersist = <T extends { id: string }>(
  {
    categories,
    category,
    message,
    persist,
    confirmDelete = window.confirm,
  }: DeleteCategoryParams<T>,
  remove: (categories: T[], categoryId: string) => T[],
): T[] | null => {
  if (!confirmDelete(message)) return null;

  const next = remove(categories, category.id);
  persist(next);
  return next;
};
