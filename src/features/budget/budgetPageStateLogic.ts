import type { ExpenseFormDraft } from "./expenseFormModels";
import { parseNonNegativeAmount } from "./budgetPageStateHelpers";
import { isExpenseAmountAllowedOnDate } from "./utils/expenseAmountRule";

export type ExpensePayload = {
  amount: number;
  date: string;
  categoryId?: string;
};

/**
 * 支出の入力値から保存用の payload を作る。入力が不正なら null。
 * 金額と日付の組み合わせは isExpenseAmountAllowedOnDate で確認する
 * （0 円は今日より前の日付だけ。今日と未来の日付は null）。
 */
export const buildExpensePayload = (params: {
  draft: ExpenseFormDraft;
  expenseDate: string;
  now?: Date;
}): ExpensePayload | null => {
  const { draft, expenseDate, now = new Date() } = params;
  const amount = parseNonNegativeAmount(draft.amount);

  if (amount === null || !expenseDate) {
    return null;
  }
  if (!isExpenseAmountAllowedOnDate(amount, expenseDate, now)) {
    return null;
  }

  return {
    amount,
    date: expenseDate,
    categoryId: draft.categoryId || undefined,
  };
};
