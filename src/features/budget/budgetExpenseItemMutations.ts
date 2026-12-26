import type { BudgetExpenseItem, BudgetExpenseItemKind } from "@/types/routine";
import { createBudgetExpenseItem } from "./budgetExpenseItemFactory";
import { updateBudgetItem } from "./budgetItemMutations";
import { addCategory, removeCategory } from "@/lib/categoryMutations";

/**
 * 支出項目（固定費・変動費）を追加する。名前が空白のみの場合は追加せず同じ配列を返す。
 */
export const addBudgetExpenseItem = (
  items: BudgetExpenseItem[],
  name: string,
  amount: number,
  kind: BudgetExpenseItemKind,
): BudgetExpenseItem[] =>
  addCategory(items, name, (normalized) =>
    createBudgetExpenseItem(normalized, amount, kind),
  );

/**
 * 支出項目の名前と金額を同時に変更する。
 */
export const updateBudgetExpenseItem = updateBudgetItem<BudgetExpenseItem>;

/**
 * 支出項目の分類（固定費/変動費）を変更する。
 */
export const updateBudgetExpenseItemKind = (
  items: BudgetExpenseItem[],
  itemId: string,
  kind: BudgetExpenseItemKind,
): BudgetExpenseItem[] =>
  items.map((item) => (item.id === itemId ? { ...item, kind } : item));

/**
 * 支出項目を削除する。
 */
export const removeBudgetExpenseItem = removeCategory<BudgetExpenseItem>;
