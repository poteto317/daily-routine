import type { BudgetCategory } from "@/types/routine";
import { createBudgetCategory } from "./budgetCategoryFactory";
import {
  addCategory,
  renameCategory,
  removeCategory,
} from "@/lib/categoryMutations";

/**
 * カテゴリを追加する。名前が空白のみの場合は追加せず同じ配列を返す。
 */
export const addBudgetCategory = (
  categories: BudgetCategory[],
  name: string,
): BudgetCategory[] => addCategory(categories, name, createBudgetCategory);

/**
 * カテゴリ名を変更する。
 */
export const renameBudgetCategory = renameCategory<BudgetCategory>;

/**
 * カテゴリを削除する。このカテゴリを参照している支出記録の categoryId は
 * そのまま残す（一括書き換えはしない。表示側で参照先が見つからない場合は
 * 何も表示しない扱いとする）。
 */
export const removeBudgetCategory = removeCategory<BudgetCategory>;
