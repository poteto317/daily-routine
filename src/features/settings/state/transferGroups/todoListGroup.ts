import {
  saveTodoCategories,
  saveTodoLists,
} from "@/features/todo-lists/storage";
import { collectTransferPayload } from "@/features/sync/sync/featureRegistry";
import { arrayField, type TransferField } from "../transferPayloadRestore";
import type { TransferPayload } from "../transferPayloadRestore";

/** Todoリストグループ。リスト本体とカテゴリは片方だけ移すと参照が壊れる */
export const collectTodoListTransferData = (): TransferPayload =>
  collectTransferPayload(["todoLists", "todoCategories"]);

export const TODO_LIST_TRANSFER_FIELDS: TransferField[] = [
  arrayField("todoLists", saveTodoLists),
  arrayField("todoCategories", saveTodoCategories),
];
