"use client";

import { BudgetNameForm, type BudgetNameFormProps } from "./BudgetNameForm";
import texts from "../locales/ja.json";
import type { BudgetExpenseItemKind } from "@/types/routine";

type Props = BudgetNameFormProps & {
  amountInput: string;
  onChangeAmount: (value: string) => void;
  kind?: BudgetExpenseItemKind;
  onChangeKind?: (kind: BudgetExpenseItemKind) => void;
};

export const BudgetAllowanceItemForm = ({
  amountInput,
  onChangeAmount,
  kind,
  onChangeKind,
  ...nameProps
}: Props) => (
  <BudgetNameForm
    {...nameProps}
    labels={texts.allowanceSettings}
    renderFields={(onKeyDown) => (
      <>
        <input
          type="number"
          value={amountInput}
          onChange={(e) => onChangeAmount(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={texts.allowanceSettings.amountPlaceholder}
          aria-label={texts.allowanceSettings.amountLabel}
          className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-400 rounded-lg bg-white dark:bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-400 mb-3"
        />
        {kind !== undefined && onChangeKind && (
          <div
            role="radiogroup"
            aria-label={texts.allowanceSettings.kindLabel}
            className="flex gap-2 mb-3"
          >
            <button
              type="button"
              role="radio"
              aria-checked={kind === "fixed"}
              onClick={() => onChangeKind("fixed")}
              className={`flex-1 text-sm px-3 py-2 rounded-lg border transition-colors ${
                kind === "fixed"
                  ? "border-blue-500 bg-blue-100 dark:bg-blue-200 text-blue-700 dark:text-blue-900"
                  : "border-gray-300 dark:border-gray-400 bg-white dark:bg-white text-gray-600 dark:text-gray-700"
              }`}
            >
              {texts.allowanceSettings.fixedLabel}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={kind === "variable"}
              onClick={() => onChangeKind("variable")}
              className={`flex-1 text-sm px-3 py-2 rounded-lg border transition-colors ${
                kind === "variable"
                  ? "border-blue-500 bg-blue-100 dark:bg-blue-200 text-blue-700 dark:text-blue-900"
                  : "border-gray-300 dark:border-gray-400 bg-white dark:bg-white text-gray-600 dark:text-gray-700"
              }`}
            >
              {texts.allowanceSettings.variableLabel}
            </button>
          </div>
        )}
      </>
    )}
  />
);
