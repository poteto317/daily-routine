import { useState } from "react";
import { readCheckoutCategories } from "@/features/budget/checkout/categories";
import { ExpenseMatches } from "@/features/budget/checkout/ExpenseMatches";
import { useExpenseMatch } from "@/features/budget/checkout/useExpenseMatch";
import budgetTexts from "@/features/budget/locales/ja.json";
import { linkedExpense, type PaymentChoice } from "./purchaseExpense";
import { fieldStyle } from "./formFields";
import { muted } from "./controls";
import type { Purchase } from "./types";
import type { Expense } from "@/types/routine";
import texts from "./locales/ja.json";

const t = texts.expense;

type Preview = { choice?: PaymentChoice; message?: string; error?: string };

/** 既存の購入を取り消す／訂正する前に、実際に影響する支出を表示する。 */
export function adjustmentPreview(
  purchase: Purchase | undefined,
  amount: number | null,
  day: Expense[] | null,
): Preview {
  if (!purchase?.budget) return { message: t.legacy };
  if (purchase.budget === "pending") return {};
  if (!day) return { error: budgetTexts.checkout.read };
  const expense = linkedExpense(day, purchase);
  const choice: PaymentChoice = {
    kind: "adjust",
    review: { day, date: purchase.date, ids: [] },
  };
  if (!expense) return { choice, message: t.unlinked };
  if (expense.origin !== "shopping") return { choice, message: t.keep };
  if (!amount) return { choice, message: t.remove };
  return { choice, message: amount === purchase.amount ? t.linked : t.adjust };
}

export function usePurchaseBudget(
  date: string,
  amount: number | null,
  previous?: Purchase,
) {
  const [categories] = useState(readCheckoutCategories);
  const [categoryId, setCategoryId] = useState("");
  const isNew = !previous || previous.budget === "pending";
  const match = useExpenseMatch("purchase", date, isNew ? amount : null);
  const adjustment = adjustmentPreview(previous, amount, match.day);
  const preview = (): Preview => {
    if (!isNew) return adjustment;
    if (!amount) return { choice: { kind: "pending" }, message: t.empty };
    if (!match.review)
      return {
        error: match.day
          ? budgetTexts.checkout.unresolved
          : budgetTexts.checkout.read,
      };
    const id = match.selected.length
      ? match.selected[0].categoryId
      : categoryId;
    const category = categories.find((c) => c.id === id);
    return { choice: { kind: "post", review: match.review, category } };
  };
  return { ...preview(), match, categories, categoryId, setCategoryId };
}

export function PurchaseBudget({
  budget,
}: {
  budget: ReturnType<typeof usePurchaseBudget>;
}) {
  const { match, choice, categories, categoryId, setCategoryId, message } =
    budget;
  if (message) return <p className={muted}>{message}</p>;
  return (
    <div className="min-w-0 space-y-3">
      <ExpenseMatches match={match} categories={categories} />
      {choice?.kind === "post" && !choice.review.ids.length && (
        <div>
          <label className="block min-w-0 text-sm font-semibold">
            {t.category}
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={fieldStyle + " mt-1.5"}
            >
              <option value="">{t.unclassified}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <span className={muted + " mt-1.5 block font-normal"}>
            {texts.purchase.budget}
          </span>
        </div>
      )}
    </div>
  );
}

export function paymentMessage(choice: PaymentChoice | undefined) {
  if (choice?.kind !== "post") return "";
  return " " + (choice.review.ids.length ? t.merged : t.added);
}
