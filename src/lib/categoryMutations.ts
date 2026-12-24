import { normalizeCategoryName } from "./normalizeCategoryName";

export const addCategory = <T>(
  categories: T[],
  name: string,
  create: (name: string) => T,
): T[] => {
  const normalized = normalizeCategoryName(name);
  return normalized ? [...categories, create(normalized)] : categories;
};

export const renameCategory = <T extends { id: string; name: string }>(
  categories: T[],
  categoryId: string,
  name: string,
): T[] =>
  categories.map((category) =>
    category.id === categoryId ? { ...category, name } : category,
  );

export const removeCategory = <T extends { id: string }>(
  categories: T[],
  categoryId: string,
): T[] => categories.filter((category) => category.id !== categoryId);
