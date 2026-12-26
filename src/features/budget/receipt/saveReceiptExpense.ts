import type { BudgetCategory } from "@/types/routine";
import type { ExpensePayload } from "../budgetPageStateLogic";
import { addExpense, getBudgetCategories } from "../storage";
import { hasSameCategory } from "../checkout/categories";

type SaveResult =
  | { type: "account" | "saveFailed" | "saved" }
  | { type: "categoryChanged"; categories: BudgetCategory[] };

/** 確認画面を開いてから同期やログイン先の変更があっても、古い選択で登録しない。 */
export const saveReceiptExpense = (
  { date, amount, categoryId }: ExpensePayload,
  categories: BudgetCategory[],
  isCurrent: () => boolean,
): SaveResult => {
  if (!isCurrent()) return { type: "account" };
  if (categoryId) {
    const latest = getBudgetCategories();
    if (!hasSameCategory(categoryId, categories, latest)) {
      return { type: "categoryChanged", categories: latest };
    }
  }
  return {
    type: addExpense(date, amount, categoryId || undefined)
      ? "saved"
      : "saveFailed",
  };
};
