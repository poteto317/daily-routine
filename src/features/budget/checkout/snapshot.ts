import { getCurrentUserId } from "@/lib/storage/core";
import { isRecord } from "@/lib/isRecord";
import { isDay } from "@/features/shopping/validation";
import type { BudgetData, Expense } from "@/types/routine";
import { reconcileExpenseLinks } from "../expenseLinks";
import { budgetSnapshot } from "../storageData";
import { CheckoutConflict, positiveYen, type ExpenseReview } from "./matching";

function uniqueId(ids: Set<string>, id: unknown) {
  if (typeof id !== "string" || !id.trim() || ids.has(id)) return false;
  ids.add(id);
  return true;
}

function validLinks(expense: Record<string, unknown>, ids: Set<string>) {
  const { origin, purchaseLinks: links } = expense;
  if (
    origin !== undefined &&
    origin !== "shopping" &&
    origin !== "receipt" &&
    origin !== "manual"
  )
    return false;
  if (links === undefined) return origin !== "shopping";
  if (!Array.isArray(links) || origin === "manual") return false;
  if (origin === "shopping" && links.length !== 1) return false;
  return links.every(
    (link: unknown) =>
      isRecord(link) &&
      uniqueId(ids, link.purchaseId) &&
      isDay(link.date) &&
      positiveYen(link.amount),
  );
}

/** 照合と書き戻しに必要な構造だけを検証し、旧支出や未知フィールドを残す。 */
export function isCheckoutBudget(value: unknown): value is BudgetData {
  if (!isRecord(value) || !isRecord(value.expenses)) return false;
  const expenseIds = new Set<string>();
  const purchaseIds = new Set<string>();
  return Object.entries(value.expenses).every(
    ([month, rows]) =>
      Array.isArray(rows) &&
      rows.every(
        (e: unknown) =>
          isRecord(e) &&
          uniqueId(expenseIds, e.id) &&
          isDay(e.date) &&
          e.date.slice(0, 7) === month &&
          Number.isFinite(e.amount) &&
          (e.categoryId === undefined || typeof e.categoryId === "string") &&
          (e.usedTime === undefined || typeof e.usedTime === "string") &&
          typeof e.createdAt === "string" &&
          validLinks(e, purchaseIds),
      ),
  );
}

export function readCheckoutBudget(): BudgetData | null {
  const uid = getCurrentUserId();
  return uid ? parseCheckoutBudget(budgetSnapshot(uid)) : null;
}

export function parseCheckoutBudget(
  raw: string | null | undefined,
): BudgetData | null {
  if (raw === null) return { expenses: {} };
  if (raw === undefined) return null;
  try {
    const data: unknown = JSON.parse(raw);
    return isCheckoutBudget(data) ? data : null;
  } catch {
    return null;
  }
}

export function expensesOn(data: BudgetData, date: string): Expense[] {
  return (data.expenses[date.slice(0, 7)] ?? [])
    .filter((expense) => expense.date === date)
    .map(reconcileExpenseLinks);
}

export function confirmedBudget(
  review: ExpenseReview,
  data: BudgetData | null,
): BudgetData {
  if (
    !data ||
    !isDay(review.date) ||
    JSON.stringify(expensesOn(data, review.date)) !== JSON.stringify(review.day)
  )
    throw new CheckoutConflict();
  return data;
}
