import { isRecord } from "@/lib/isRecord";
import type { BudgetCategory } from "@/types/routine";
import { getBudgetCategories } from "../storageCategories";

/** 復元したカテゴリは、IDで一意に参照できるものだけを表示・照合する。保存元は変更しない。 */
export function readCheckoutCategories(): BudgetCategory[] {
  const rows: unknown = getBudgetCategories();
  if (!Array.isArray(rows)) return [];
  const entries = new Map<string, BudgetCategory | null>();
  for (const row of rows) {
    if (!isRecord(row) || typeof row.id !== "string" || !row.id.trim())
      continue;
    const { id, name, createdAt } = row;
    if (
      entries.has(id) ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof createdAt !== "string"
    ) {
      entries.set(id, null);
    } else {
      entries.set(id, { id, name, createdAt });
    }
  }
  return [...entries.values()].filter((entry) => entry !== null);
}

export const categoryName = (
  id: string | undefined,
  categories: BudgetCategory[],
) => categories.find((category) => category.id === id)?.name;

export const hasSameCategory = (
  id: string,
  original: BudgetCategory[],
  current: BudgetCategory[],
) => {
  const before = categoryName(id, original);
  return before !== undefined && before === categoryName(id, current);
};
