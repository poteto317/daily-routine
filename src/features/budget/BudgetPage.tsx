"use client";

import { BudgetReceipt } from "./receipt/BudgetReceipt";
import { BudgetMonthlyExport } from "./components/BudgetMonthlyExport";
import { toMonthKey } from "./utils/date";
import { CardPanel } from "@/components";
import { BudgetExpenseForm } from "@/features/budget/components/BudgetExpenseForm";
import { BudgetExpenseList } from "@/features/budget/components/BudgetExpenseList";
import { BudgetMonthNavigation } from "@/features/budget/components/BudgetMonthNavigation";
import { BudgetDailySummaryCards } from "@/features/budget/components/BudgetDailySummaryCards";
import { BudgetMissingExpenseDays } from "@/features/budget/components/BudgetMissingExpenseDays";
import { useBudgetPageState } from "@/features/budget/useBudgetPageState";
import { useNavigationContext } from "@/features/routine/pages/NavigationContext";
import budgetTexts from "@/features/budget/locales/ja.json";

export const BudgetPage = () => {
  const navigate = useNavigationContext();
  const { view, actions } = useBudgetPageState({ navigate });
  const month = toMonthKey(view.currentDate);

  return (
    <div className="min-h-screen bg-linear-to-br from-green-50 to-emerald-100 dark:from-slate-400 dark:to-slate-300">
      <main className="max-w-4xl mx-auto px-4 py-8">
        <CardPanel className="p-6! sm:p-8! mb-0!">
          <div className="flex items-center justify-center mb-2">
            <h2 className="text-3xl font-bold text-gray-900 dark:text-black text-center">
              {budgetTexts.page.title}
            </h2>
          </div>
          <div className="flex justify-end gap-4 mb-2">
            <button
              type="button"
              onClick={actions.navigateToSummary}
              className="text-sm text-blue-600 dark:text-blue-800 hover:underline"
            >
              {budgetTexts.page.summaryPageLabel}
            </button>
            <button
              type="button"
              onClick={actions.navigateToCategoryManagement}
              className="text-sm text-blue-600 dark:text-blue-800 hover:underline"
            >
              {budgetTexts.page.categoryManagementLabel}
            </button>
          </div>
          <BudgetMonthNavigation
            currentDate={view.currentDate}
            isCurrentMonth={view.isCurrentMonth}
            onGoToCurrentMonth={actions.goToCurrentMonth}
            onNextMonth={actions.goToNextMonth}
            onPreviousMonth={actions.goToPreviousMonth}
          />
          <BudgetMonthlyExport
            key={month}
            month={month}
            expenses={view.expenses}
            categories={view.categories}
          />
          <BudgetDailySummaryCards
            dailyRemainingBudget={view.dailyRemainingBudget}
            isCurrentMonth={view.isCurrentMonth}
            todayExpense={view.todayExpense}
          />
          {!view.showExpenseForm && !view.editingExpense.id && (
            <BudgetReceipt month={month} onSaved={actions.onReceiptSaved} />
          )}
          <BudgetMissingExpenseDays
            dates={view.missingExpenseDates}
            onSelectDate={actions.startAddExpenseOnDate}
          />
          {!view.showExpenseForm && (
            <button
              onClick={actions.openExpenseForm}
              className="w-full py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-bold mb-6"
            >
              {budgetTexts.page.addExpenseLabel}
            </button>
          )}
          {view.showExpenseForm && (
            <BudgetExpenseForm
              categories={view.categories}
              draft={view.expenseDraft}
              date={view.expenseDate}
              scrollRequestKey={view.formOpenRequest}
              onAdd={actions.handleAddExpense}
              onAmountChange={actions.handleExpenseAmountChange}
              onCancel={actions.closeExpenseForm}
              onCategoryIdChange={actions.handleExpenseCategoryIdChange}
              onDateChange={actions.handleExpenseDateChange}
            />
          )}
          <BudgetExpenseList
            categories={view.categories}
            expenses={view.expenses}
            editingExpense={view.editingExpense}
            onStartEdit={actions.startEditExpense}
            onCancelEdit={actions.cancelEditExpense}
            onSaveEdit={actions.handleUpdateExpense}
            onEditDateChange={actions.handleEditExpenseDateChange}
            onEditAmountChange={actions.handleEditExpenseAmountChange}
            onEditCategoryIdChange={actions.handleEditExpenseCategoryIdChange}
            onDelete={(expenseId) => {
              if (window.confirm(budgetTexts.page.confirmDeleteExpense)) {
                actions.handleDeleteExpense(expenseId);
              }
            }}
          />
        </CardPanel>
      </main>
    </div>
  );
};
