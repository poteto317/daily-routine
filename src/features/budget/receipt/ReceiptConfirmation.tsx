import Image from "next/image";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { readPurchaseNames } from "@/features/shopping/storage";
import type { BudgetCategory } from "@/types/routine";
import texts from "../locales/ja.json";
import { isReceiptDate, parseYen, type ReceiptDraft } from "./receiptDraft";
import { ExpenseMatches } from "../checkout/ExpenseMatches";
import { useExpenseMatch } from "../checkout/useExpenseMatch";
import { saveReceiptExpense } from "./saveReceiptExpense";

const t = texts.receipt;
const inputClass =
  "mt-1 block w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600";

type Props = {
  draft: ReceiptDraft;
  categories: BudgetCategory[];
  image: string;
  isCurrent: () => boolean;
  onAccountChange: () => void;
  onCancel: () => void;
  onSaved: (date: string, merged: boolean) => void;
};

export const ReceiptConfirmation = ({
  draft,
  categories: initialCategories,
  image,
  isCurrent,
  onAccountChange,
  onCancel,
  onSaved,
}: Props) => {
  const [date, setDate] = useState(draft.date);
  const [amountText, setAmountText] = useState(draft.amount);
  const [categories, setCategories] = useState(initialCategories);
  // 未分類（空文字）と、同期による変更後の選び直し待ち（null）を分ける。
  const [categoryId, setCategoryId] = useState<string | null>(draft.categoryId);
  const reselectValue = useId();
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const amount = parseYen(amountText);
  const match = useExpenseMatch("receipt", date, amount);
  const names = useMemo(() => readPurchaseNames(match.day ?? []), [match.day]);
  const [recheck, setRecheck] = useState(false);
  const valid =
    isReceiptDate(date) &&
    amount !== null &&
    categoryId !== null &&
    !recheck &&
    match.review !== null;

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView?.({ block: "center" });
  }, []);

  const save = () => {
    if (saving.current || !valid || !match.review) return;
    saving.current = true;
    const result = saveReceiptExpense(
      { date, amount, categoryId },
      categories,
      isCurrent,
      match.review,
    );
    if (result.type === "saved")
      return onSaved(date, match.review.ids.length > 0);
    saving.current = false;
    if (result.type === "account") return onAccountChange();
    if (result.type === "changed") setRecheck(true);
    if (result.type === "categoryChanged") {
      // 会計の選択と確認時点の支出を維持し、再登録時も支出の変更を検知する。
      setCategoryId(null);
      setCategories(result.categories);
    }
    setError(t[result.type]);
  };

  return (
    <div
      ref={panel}
      tabIndex={-1}
      role="group"
      aria-label={t.review}
      className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-slate-800 focus:outline-none dark:bg-emerald-100"
    >
      <div>
        <h3 className="text-lg font-bold text-emerald-950">{t.review}</h3>
        <p className="font-normal">{t.guidance}</p>
      </div>
      <details>
        <summary className="cursor-pointer text-emerald-800 underline underline-offset-2">
          {t.preview}
        </summary>
        <Image
          unoptimized
          src={"data:image/jpeg;base64," + image}
          width={600}
          height={800}
          alt={t.previewAlt}
          className="mx-auto mt-2 h-auto max-w-full rounded-lg"
        />
      </details>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          {t.date}
          <input
            required
            type="date"
            value={date}
            min="1000-01-01"
            max="9999-12-31"
            onChange={(event) => setDate(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="min-w-0">
          {t.amount}
          <input
            required
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={amountText}
            onChange={(event) => setAmountText(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      {amountText && amount === null && (
        <p className="text-red-800">{t.amountHint}</p>
      )}
      <label className="block">
        {t.category}
        <select
          className={inputClass}
          value={categoryId ?? reselectValue}
          onChange={(event) => {
            setCategoryId(event.target.value);
            if (!recheck) setError(null);
          }}
        >
          {categoryId === null && (
            <option value={reselectValue} disabled>
              {t.reselect}
            </option>
          )}
          <option value="">{t.none}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      {recheck ? (
        <button
          type="button"
          className="min-h-11 font-bold text-emerald-900 underline"
          onClick={() => {
            if (!isCurrent()) return onAccountChange();
            match.refresh();
            setRecheck(false);
            setError(null);
          }}
        >
          {t.checkAgain}
        </button>
      ) : (
        <ExpenseMatches match={match} categories={categories} names={names} />
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!valid}
          onClick={save}
          className="grow rounded-lg bg-emerald-700 px-3 py-3 font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t.submit}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="w-full min-[365px]:w-auto rounded-lg border border-slate-300 bg-white px-3 py-3 text-slate-800 hover:bg-slate-100"
        >
          {t.cancel}
        </button>
      </div>
    </div>
  );
};
