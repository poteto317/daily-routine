import type { Expense } from "@/types/routine";

export type MatchMode = "purchase" | "receipt";
export type ExpenseReview = {
  date: string;
  day: Expense[];
  ids: string[];
};

export class CheckoutConflict extends Error {}

export const positiveYen = (amount: unknown): amount is number =>
  typeof amount === "number" && Number.isSafeInteger(amount) && amount > 0;

export function receiptAllocation(amount: number, selected: Expense[]) {
  return {
    amount,
    purchaseLinks: selected.flatMap((expense) => expense.purchaseLinks ?? []),
  };
}

/** 値引き時は負の差額も示す。複数の購入の合計は安全な整数の範囲を超えうる。 */
export function remainingYen(
  expense: Pick<Expense, "amount" | "purchaseLinks">,
) {
  return (expense.purchaseLinks ?? []).reduce(
    (left, link) => left - BigInt(link.amount),
    BigInt(expense.amount),
  );
}

export function matchExpenses(mode: MatchMode, day: Expense[], amount: number) {
  const candidates = day.filter((expense) => {
    if (!positiveYen(expense.amount) || expense.origin === "manual")
      return false;
    if (mode === "receipt")
      return expense.origin === "shopping"
        ? expense.purchaseLinks?.[0]?.amount === expense.amount
        : expense.amount === amount;
    if (expense.origin === "shopping" || remainingYen(expense) <= 0)
      return false;
    // 登録元のない古い支出は、購入額をカバーできるものだけを提示する。
    return (
      expense.origin === "receipt" || remainingYen(expense) >= BigInt(amount)
    );
  });
  const exact = candidates.filter(
    (expense) =>
      expense.amount === amount &&
      (mode === "receipt" || !expense.purchaseLinks?.length),
  );
  // null は判断待ち。空配列は既存の支出に含めずに新規計上する。
  const suggested =
    exact.length === 1 ? [exact[0].id] : candidates.length ? null : [];
  return { candidates, suggested };
}

/** 保存時にも画面と同じ規則を使い、別の会計同士をまとめない。 */
export function selectedExpenses(
  mode: MatchMode,
  review: ExpenseReview,
  amount: number,
): Expense[] {
  if (!positiveYen(amount)) throw new CheckoutConflict();
  const { candidates } = matchExpenses(mode, review.day, amount);
  const ids = new Set(review.ids);
  const selected = candidates.filter((expense) => ids.has(expense.id));
  if (
    selected.length !== review.ids.length ||
    selected.some((expense) => expense.date !== review.date) ||
    selected.filter((expense) => expense.origin !== "shopping").length > 1
  )
    throw new CheckoutConflict();
  return selected;
}
