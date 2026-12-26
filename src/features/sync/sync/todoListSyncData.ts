import {
  getTodoCategories,
  getTodoLists,
  saveTodoCategories,
  saveTodoLists,
} from "@/features/todo-lists/storage";
import {
  STORAGE_KEY_TODO_CATEGORIES,
  STORAGE_KEY_TODO_LISTS,
} from "@/features/todo-lists/storageKeys";
import type { SyncFeatureEntry } from "./syncFeature";
import { syncFieldEntry } from "./syncFieldEntry";

/** 並び順がそのまま保存順になる */
export const todoListSyncFeatures: readonly SyncFeatureEntry[] = [
  syncFieldEntry({
    key: "todoLists",
    storageKey: STORAGE_KEY_TODO_LISTS,
    kind: "array",
    read: getTodoLists,
    write: saveTodoLists,
  }),
  syncFieldEntry({
    key: "todoCategories",
    storageKey: STORAGE_KEY_TODO_CATEGORIES,
    kind: "array",
    read: getTodoCategories,
    write: saveTodoCategories,
  }),
];
