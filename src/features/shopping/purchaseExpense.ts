import type { BudgetCategory, BudgetData, Expense } from "@/types/routine";
import { createExpense } from "@/features/budget/storageExpenses";
import {
  CheckoutConflict,
  positiveYen,
  selectedExpenses,
  type ExpenseReview,
} from "@/features/budget/checkout/matching";
import { categoryName } from "@/features/budget/checkout/categories";
import { confirmedBudget } from "@/features/budget/checkout/snapshot";
import { replaceExpenses } from "@/features/budget/checkout/replaceExpenses";
import type { Purchase, ShoppingItem } from "./types";

export type PaymentChoice =
  | { kind: "pending" }
  | { kind: "post"; review: ExpenseReview; category?: BudgetCategory }
  | { kind: "adjust"; review: ExpenseReview };

export type PurchasePayment = PaymentChoice & { purchaseId: string };
type PurchaseResult = { item: ShoppingItem; budget?: BudgetData };

/** 削除・手動訂正・片側だけの復元後は、同日同額の別の支出を代用しない。 */
export function linkedExpense(day: Expense[], purchase: Purchase) {
  if (purchase.budget !== "posted") return;
  return day.find(
    (expense) =>
      expense.date === purchase.date &&
      (expense.origin !== "shopping" || expense.amount === purchase.amount) &&
      expense.purchaseLinks?.some(
        (link) =>
          link.purchaseId === purchase.id && link.amount === purchase.amount,
      ),
  );
}

function mark(
  item: ShoppingItem,
  purchase: Purchase,
  budget: Purchase["budget"],
): ShoppingItem {
  return {
    ...item,
    purchases: item.purchases.map((p) =>
      p.id === purchase.id ? { ...p, budget } : p,
    ),
  };
}

function postPayment(
  data: BudgetData,
  next: ShoppingItem,
  purchase: Purchase,
  { review, category }: Extract<PaymentChoice, { kind: "post" }>,
  categories: BudgetCategory[],
): PurchaseResult {
  const { amount, date, id } = purchase;
  if (!positiveYen(amount) || date !== review.date)
    throw new CheckoutConflict();
  if (
    Object.values(data.expenses).some((rows) =>
      rows.some((e) => e.purchaseLinks?.some((link) => link.purchaseId === id)),
    )
  )
    throw new CheckoutConflict();

  const selected = selectedExpenses("purchase", review, amount);
  // レシートの参照先が最初からなければ未分類のまま許可し、確認中の改名・削除・復元は止める。
  const categoryId = selected.length ? selected[0].categoryId : category?.id;
  const shown = category?.id === categoryId ? category?.name : undefined;
  if (categoryId && categoryName(categoryId, categories) !== shown)
    throw new CheckoutConflict();
  const base =
    selected[0] ?? createExpense({ amount, date, categoryId }, "shopping");
  const linked = {
    ...base,
    purchaseLinks: [
      ...(base.purchaseLinks ?? []),
      { purchaseId: id, date, amount },
    ],
  };
  return {
    item: mark(next, purchase, "posted"),
    budget: replaceExpenses(data, date, selected, linked),
  };
}

function adjustPayment(
  data: BudgetData,
  next: ShoppingItem,
  before: Purchase,
  after: Purchase | undefined,
  review: ExpenseReview,
): PurchaseResult {
  if (before.date !== review.date || review.ids.length)
    throw new CheckoutConflict();
  if (before.amount === after?.amount) return { item: next };
  const existing = linkedExpense(review.day, before);
  if (!existing) return { item: next };

  const amount = after?.amount;
  const links = existing.purchaseLinks!.flatMap((link) => {
    if (link.purchaseId !== before.id) return [link];
    return positiveYen(amount) ? [{ ...link, amount }] : [];
  });
  // 単独の買い物だけを増減する。レシートや旧支出では支払合計を保つ。
  const single = existing.origin === "shopping";
  const updated =
    single && !positiveYen(amount)
      ? null
      : {
          ...existing,
          amount: single && positiveYen(amount) ? amount : existing.amount,
          purchaseLinks: links,
        };
  return {
    item: after && !positiveYen(amount) ? mark(next, after, "pending") : next,
    budget: replaceExpenses(data, before.date, [existing], updated),
  };
}

export function preparePurchaseExpense(
  original: ShoppingItem,
  next: ShoppingItem,
  payment: PurchasePayment,
  data: BudgetData | null,
  categories: BudgetCategory[],
): PurchaseResult {
  const before = original.purchases.find((p) => p.id === payment.purchaseId);
  const after = next.purchases.find((p) => p.id === payment.purchaseId);
  if (before && after && before.date !== after.date)
    throw new CheckoutConflict();
  if (payment.kind === "adjust") {
    if (!before || before.budget !== "posted") throw new CheckoutConflict();
    return adjustPayment(
      confirmedBudget(payment.review, data),
      next,
      before,
      after,
      payment.review,
    );
  }
  if (!after || (before && before.budget !== "pending"))
    throw new CheckoutConflict();
  if (payment.kind === "post")
    return postPayment(
      confirmedBudget(payment.review, data),
      next,
      after,
      payment,
      categories,
    );
  if (positiveYen(after.amount)) throw new CheckoutConflict();
  return { item: mark(next, after, "pending") };
}
