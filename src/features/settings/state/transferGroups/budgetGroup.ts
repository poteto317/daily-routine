import {
  saveBudgetCategories,
  saveBudgetData,
  saveBudgetExpenseItems,
  saveBudgetIncomeItems,
} from "@/features/budget/storage";
import { collectTransferPayload } from "@/features/sync/sync/featureRegistry";
import { DATA_TRANSFER_ERROR_MESSAGES } from "../errorMessages";
import {
  arrayField,
  objectField,
  type TransferField,
  type TransferPayload,
} from "../transferPayloadRestore";

const invalid = DATA_TRANSFER_ERROR_MESSAGES.invalidFieldFormat;

/** 家計簿グループ。設定・カテゴリ・収入項目・支出項目をまとめて扱う */
export const collectBudgetTransferData = (): TransferPayload =>
  collectTransferPayload([
    "budgetData",
    "budgetCategories",
    "budgetIncomeItems",
    "budgetExpenseItems",
  ]);

export const BUDGET_TRANSFER_FIELDS: TransferField[] = [
  objectField("budgetData", saveBudgetData, invalid("budgetData")),
  arrayField(
    "budgetCategories",
    saveBudgetCategories,
    invalid("budgetCategories"),
  ),
  arrayField(
    "budgetIncomeItems",
    saveBudgetIncomeItems,
    invalid("budgetIncomeItems"),
  ),
  arrayField(
    "budgetExpenseItems",
    saveBudgetExpenseItems,
    invalid("budgetExpenseItems"),
  ),
];
