import type { TodoCategory } from "./types";
import { getStorageItem, setStorageItem } from "@/lib/storage/core";
import { STORAGE_KEY_TODO_CATEGORIES } from "./storageKeys";

export const getTodoCategories = (): TodoCategory[] => {
  return getStorageItem<TodoCategory[]>(STORAGE_KEY_TODO_CATEGORIES, []);
};

export const saveTodoCategories = (categories: TodoCategory[]): void => {
  setStorageItem(STORAGE_KEY_TODO_CATEGORIES, categories);
};
