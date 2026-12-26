import type { BudgetCategory } from "@/types/routine";
import type { ExpensePayload } from "../budgetPageStateLogic";
import {
  readCheckoutCategories,
  categoryName,
  hasSameCategory,
} from "../checkout/categories";
import { saveBudgetData } from "../storageData";
import { applyReceipt } from "../checkout/receiptExpense";
import { readCheckoutBudget } from "../checkout/snapshot";
import { CheckoutConflict, type ExpenseReview } from "../checkout/matching";

type SaveResult =
  | { type: "account" | "saveFailed" | "saved" | "changed" }
  | { type: "categoryChanged"; categories: BudgetCategory[] };

/** 確認画面を開いてから同期やログイン先の変更があっても、古い選択で登録しない。 */
export const saveReceiptExpense = (
  payment: ExpensePayload,
  categories: BudgetCategory[],
  isCurrent: () => boolean,
  review: ExpenseReview,
): SaveResult => {
  if (!isCurrent()) return { type: "account" };
  const { categoryId } = payment;
  const latest = readCheckoutCategories();
  // 新たなカテゴリと、選択した会計に表示されたカテゴリを両方照合する。
  const selected = new Set(review.ids);
  const changed = review.day.some(
    (e) =>
      selected.has(e.id) &&
      categoryName(e.categoryId, categories) !==
        categoryName(e.categoryId, latest),
  );
  if (
    changed ||
    (categoryId && !hasSameCategory(categoryId, categories, latest))
  ) {
    return { type: "categoryChanged", categories: latest };
  }
  const data = readCheckoutBudget();
  if (!data) return { type: "changed" };
  try {
    const next = applyReceipt(data, payment, review);
    if (!isCurrent()) return { type: "account" };
    // 本体が保存済みで通知だけ失敗したとき、押し直しで重複させない。
    const saved =
      saveBudgetData(next) ||
      JSON.stringify(readCheckoutBudget()) === JSON.stringify(next);
    return { type: saved ? "saved" : "saveFailed" };
  } catch (error) {
    return {
      type: error instanceof CheckoutConflict ? "changed" : "saveFailed",
    };
  }
};
