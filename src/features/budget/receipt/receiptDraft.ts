import type { BudgetCategory } from "@/types/routine";
import {
  daysInMonthByKey,
  getDayFromDateValue,
  getMonthKeyFromDateValue,
} from "../utils/date";
import type { ExpenseFormDraft } from "../expenseFormModels";

export type ReceiptDraft = ExpenseFormDraft & { date: string };

export const isReceiptDate = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) &&
  getDayFromDateValue(value) <=
    daysInMonthByKey(getMonthKeyFromDateValue(value));

const isYen = (value: unknown): value is number =>
  typeof value === "number" && value > 0 && Number.isSafeInteger(value);

export const parseYen = (value: string): number | null => {
  const amount = Number(value);
  return /^\d+$/.test(value) && isYen(amount) ? amount : null;
};

/** 対象外の写真と壊れた応答を区別し、送信した並びでカテゴリを復元する。 */
export const toReceiptDraft = (
  data: unknown,
  sent: BudgetCategory[],
): ReceiptDraft | null => {
  if (data === null) return null;
  if (
    !data ||
    typeof data !== "object" ||
    !("date" in data) ||
    !("amount" in data) ||
    !("categoryIndex" in data)
  ) {
    throw new Error("Invalid receipt response");
  }
  const { date, amount, categoryIndex } = data;
  const category =
    typeof categoryIndex === "number" && Number.isInteger(categoryIndex)
      ? sent[categoryIndex - 1]
      : undefined;
  return {
    date: isReceiptDate(date) ? date : "",
    amount: isYen(amount) ? String(amount) : "",
    categoryId: category?.id ?? "",
  };
};

export const hasSameCategory = (
  id: string,
  original: BudgetCategory[],
  current: BudgetCategory[],
) => {
  const selected = original.find((category) => category.id === id);
  return (
    selected !== undefined &&
    current.some(
      (category) => category.id === id && category.name === selected.name,
    )
  );
};
