import { useMemo } from "react";
import type { Expense } from "@/types/routine";
import { buildBudgetCategoryLookup, resolveExpenseCategory } from "../helpers";
import { sortExpensesByDateDesc } from "../budgetExpenseListSort";
import budgetTexts from "../locales/ja.json";
import {
  BudgetExpenseListItem,
  type BudgetExpenseListItemProps,
} from "./BudgetExpenseListItem";

type BudgetExpenseListProps = Omit<
  BudgetExpenseListItemProps,
  "expense" | "category"
> & { expenses: Expense[] };

export const BudgetExpenseList = ({
  categories,
  expenses,
  ...rowProps
}: BudgetExpenseListProps) => {
  const sortedExpenses = useMemo(
    () => sortExpensesByDateDesc(expenses),
    [expenses],
  );
  const categoryLookup = useMemo(
    () => buildBudgetCategoryLookup(categories),
    [categories],
  );

  return (
    <div className="mt-6">
      <h3 className="text-xl font-bold text-gray-900 dark:text-black mb-4">
        {budgetTexts.expenseList.title}
      </h3>
      {sortedExpenses.length === 0 ? (
        <div className="text-center py-8 text-gray-500 dark:text-gray-600">
          {budgetTexts.expenseList.empty}
        </div>
      ) : (
        <div className="space-y-2">
          {sortedExpenses.map((expense) => (
            <BudgetExpenseListItem
              key={expense.id}
              {...rowProps}
              expense={expense}
              category={resolveExpenseCategory(categoryLookup, expense)}
              categories={categories}
            />
          ))}
        </div>
      )}
    </div>
  );
};
