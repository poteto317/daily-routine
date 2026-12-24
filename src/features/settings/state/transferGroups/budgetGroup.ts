import {
  saveBudgetCategories,
  saveBudgetData,
  saveBudgetExpenseItems,
  saveBudgetIncomeItems,
} from "@/features/budget/storage";
import { collectTransferPayload } from "@/features/sync/sync/featureRegistry";
import {
  arrayField,
  objectField,
  type TransferField,
  type TransferPayload,
} from "../transferPayloadRestore";

/** 家計簿グループ。設定・カテゴリ・収入項目・支出項目をまとめて扱う */
export const collectBudgetTransferData = (): TransferPayload =>
  collectTransferPayload([
    "budgetData",
    "budgetCategories",
    "budgetIncomeItems",
    "budgetExpenseItems",
  ]);

export const BUDGET_TRANSFER_FIELDS: TransferField[] = [
  objectField("budgetData", saveBudgetData),
  arrayField("budgetCategories", saveBudgetCategories),
  arrayField("budgetIncomeItems", saveBudgetIncomeItems),
  arrayField("budgetExpenseItems", saveBudgetExpenseItems),
];
