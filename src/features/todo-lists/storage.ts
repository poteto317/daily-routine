import {
  getCurrentUserId,
  getRawScopedStorageItem,
  getStorageItem,
  removeStorageItem,
  removeUnscopedStorageItem,
  setStorageItem,
} from "@/lib/storage/core";
import type { TodoList } from "./types";
import {
  STORAGE_KEY_SELECTED_TODO_LIST_ID,
  STORAGE_KEY_TODO_LISTS,
} from "./storageKeys";

export { getTodoCategories, saveTodoCategories } from "./storageCategories";

const STORAGE_KEY = STORAGE_KEY_TODO_LISTS;
const SELECTED_TODO_LIST_ID_KEY = STORAGE_KEY_SELECTED_TODO_LIST_ID;

export const getTodoLists = (): TodoList[] => {
  return getStorageItem<TodoList[]>(STORAGE_KEY, []);
};

export const saveTodoLists = (lists: TodoList[]): void => {
  setStorageItem(STORAGE_KEY, lists);
};

export const getStoredSelectedTodoListId = (): string | null => {
  const parsed = getStorageItem<string | null>(SELECTED_TODO_LIST_ID_KEY, null);
  if (typeof parsed === "string") {
    return parsed;
  }

  const raw = getRawScopedStorageItem(SELECTED_TODO_LIST_ID_KEY);
  if (raw === null) {
    return null;
  }

  const uidAtRead = getCurrentUserId();
  // getSnapshot より後（購読後）に回す。queueMicrotask だと描画起点の購読より先に
  // LOCAL_DATA_UPDATED_AT_EVENT が飛ぶ余地がある。
  // その間に別 ID / null が保存されていたら旧 raw で上書きしない。
  setTimeout(() => {
    if (getCurrentUserId() !== uidAtRead) {
      return;
    }
    if (getRawScopedStorageItem(SELECTED_TODO_LIST_ID_KEY) !== raw) {
      return;
    }
    setStorageItem(SELECTED_TODO_LIST_ID_KEY, raw);
  }, 0);
  return raw;
};

export const saveSelectedTodoListId = (id: string | null): void => {
  if (id === null) {
    removeStorageItem(SELECTED_TODO_LIST_ID_KEY);
    // 未スコープに残ると次回 migrate で選択が復活する
    removeUnscopedStorageItem(SELECTED_TODO_LIST_ID_KEY);
    return;
  }

  setStorageItem(SELECTED_TODO_LIST_ID_KEY, id);
};
