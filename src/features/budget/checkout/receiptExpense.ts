import type { BudgetData, Expense } from "@/types/routine";
import type { ExpensePayload } from "../budgetPageStateLogic";
import { createExpense } from "../storageExpenses";
import {
  CheckoutConflict,
  selectedExpenses,
  receiptAllocation,
  type ExpenseReview,
} from "./matching";
import { confirmedBudget } from "./snapshot";
import { replaceExpenses } from "./replaceExpenses";

export function applyReceipt(
  data: BudgetData,
  payment: ExpensePayload,
  review: ExpenseReview,
): BudgetData {
  if (payment.date !== review.date) throw new CheckoutConflict();
  confirmedBudget(review, data);
  const selected = selectedExpenses("receipt", review, payment.amount);
  // 再撮影で購入を追加するときも、元の会計を残す。
  const base =
    selected.find((expense) => expense.origin !== "shopping") ?? selected[0];
  const receipt: Expense = {
    ...(base ?? createExpense(payment, "receipt")),
    ...receiptAllocation(payment.amount, selected),
    categoryId: payment.categoryId || undefined,
    origin: "receipt",
  };
  return replaceExpenses(data, payment.date, selected, receipt);
}
