import type { TodoList } from "./types";

/** 対象リストの内容と更新時刻を一緒に変更する。ほかのリストの参照は保つ。 */
export const updateTodoList = (
  lists: TodoList[],
  listId: string,
  changes: (list: TodoList) => Partial<TodoList>,
): TodoList[] =>
  lists.map((list) =>
    list.id === listId
      ? { ...list, ...changes(list), updatedAt: new Date().toISOString() }
      : list,
  );
