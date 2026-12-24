import type { PersistTodoLists, TodoList } from "./types";

export type WithTodoPersistence<T> = T & { persist: PersistTodoLists };

/** 保存した配列をそのまま呼び出し側にも返す。 */
export const persistTodoChange = (
  nextLists: TodoList[],
  persist: PersistTodoLists,
): TodoList[] => {
  persist(nextLists);
  return nextLists;
};
