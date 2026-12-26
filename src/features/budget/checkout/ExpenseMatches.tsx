import { useId } from "react";
import type { BudgetCategory, Expense } from "@/types/routine";
import { resolveExpenseUsedTime } from "../budgetExpenseListSort";
import texts from "../locales/ja.json";
import { categoryName } from "./categories";
import { positiveYen, receiptAllocation, remainingYen } from "./matching";
import type { ExpenseMatch } from "./useExpenseMatch";

const t = texts.checkout;
const yen = (amount: number | bigint) => amount.toLocaleString("ja-JP") + t.yen;
type Props = {
  match: ExpenseMatch;
  categories: BudgetCategory[];
  names?: ReadonlyMap<string, string>;
};

function Summary({
  selected,
  mode,
  amount,
}: {
  selected: Expense[];
  mode: ExpenseMatch["mode"];
  amount: number;
}) {
  const purchase = mode === "purchase";
  const total = purchase ? selected[0].amount : amount;
  const left = purchase
    ? remainingYen(selected[0]) - BigInt(amount)
    : remainingYen(receiptAllocation(total, selected));
  return (
    <p
      className="pt-1 text-sm font-medium text-teal-900 dark:text-teal-100"
      aria-live="polite"
    >
      {left < 0 && (
        <>
          {t.items}
          {(-left).toLocaleString("ja-JP")}
          {t.over}
        </>
      )}
      {t.total}
      <strong>{yen(total)}</strong>
      {t.one}
      {purchase && t.preserve}
    </p>
  );
}

function Options({ match, categories, names }: Props) {
  const group = useId();
  const { mode, select, candidates, selected } = match;
  const purchase = mode === "purchase";
  const hasExisting = selected.some((e) => e.origin !== "shopping");
  return (
    <div className="space-y-2">
      {candidates.map((expense, i) => {
        const fromShopping = expense.origin === "shopping";
        const link = expense.purchaseLinks?.[0];
        const title = fromShopping
          ? (names?.get(expense.id) ?? t.shopping)
          : expense.origin === "receipt"
            ? t.receipt
            : t.legacy;
        const category =
          categoryName(expense.categoryId, categories) ?? texts.receipt.none;
        const checked = selected.includes(expense);
        const disabled = !purchase && !fromShopping && hasExisting && !checked;
        return (
          <label
            key={expense.id}
            className={
              "flex min-w-0 items-center gap-3 rounded-xl border p-3 " +
              (checked
                ? "border-teal-600 bg-teal-50 dark:border-teal-400 dark:bg-teal-950"
                : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800") +
              (disabled ? " opacity-60" : " cursor-pointer")
            }
          >
            <input
              className="size-5 shrink-0 accent-teal-700"
              name={group}
              type={purchase ? "radio" : "checkbox"}
              checked={checked}
              disabled={disabled}
              onChange={() => select(expense.id)}
            />
            <span className="min-w-0 grow wrap-anywhere">
              <span className="flex flex-wrap justify-between gap-x-2 font-bold">
                <span className="min-w-0">{title}</span>
                <span>{yen(expense.amount)}</span>
              </span>
              <span className="block text-xs text-slate-600 dark:text-slate-300">
                {category} · {resolveExpenseUsedTime(expense)}{" "}
                {candidates.length > 1 && " · #" + (i + 1)}
              </span>
              {purchase && link && (
                <span className="block font-medium text-teal-800 dark:text-teal-200">
                  {t.remaining}
                  {yen(remainingYen(expense))}
                </span>
              )}
            </span>
          </label>
        );
      })}
      <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 font-semibold">
        <input
          type="radio"
          name={group}
          className="size-5 shrink-0 accent-teal-700"
          checked={match.review?.ids.length === 0}
          onChange={() => select(null)}
        />
        {t.separate}
      </label>
    </div>
  );
}

export function ExpenseMatches({ match, categories, names }: Props) {
  const { amount, day, mode, automatic, selected, candidates } = match;
  if (!positiveYen(amount)) return null;
  if (!day)
    return (
      <div className="text-sm">
        <p role="alert">{t.read}</p>
        <button
          type="button"
          onClick={match.refresh}
          className="min-h-11 underline"
        >
          {t.refresh}
        </button>
      </div>
    );
  if (!candidates.length) return null;
  return (
    <fieldset className="min-w-0 space-y-2 rounded-xl border border-teal-300 bg-white p-3 text-sm text-slate-900 dark:border-teal-700 dark:bg-slate-900 dark:text-slate-50">
      <legend className="px-1 text-base font-bold">{t.title}</legend>
      <p>
        {automatic
          ? t.auto
          : mode === "purchase"
            ? t.purchaseHint
            : t.receiptHint}
      </p>
      <Options match={match} categories={categories} names={names} />
      {selected.length > 0 && (
        <Summary selected={selected} mode={mode} amount={amount} />
      )}
    </fieldset>
  );
}
