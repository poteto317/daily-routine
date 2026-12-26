import type { BudgetIncomeItem } from "@/types/routine";
import { createBudgetIncomeItem } from "./budgetIncomeItemFactory";
import { updateBudgetItem } from "./budgetItemMutations";
import { addCategory, removeCategory } from "@/lib/categoryMutations";

/**
 * 収入項目を追加する。名前が空白のみの場合は追加せず同じ配列を返す。
 */
export const addBudgetIncomeItem = (
  items: BudgetIncomeItem[],
  name: string,
  amount: number,
): BudgetIncomeItem[] =>
  addCategory(items, name, (normalized) =>
    createBudgetIncomeItem(normalized, amount),
  );

/**
 * 収入項目の名前と金額を同時に変更する。
 */
export const updateBudgetIncomeItem = updateBudgetItem<BudgetIncomeItem>;

/**
 * 収入項目を削除する。
 */
export const removeBudgetIncomeItem = removeCategory<BudgetIncomeItem>;
