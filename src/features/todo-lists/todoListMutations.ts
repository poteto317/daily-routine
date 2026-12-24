import { updateTodoList } from "./updateTodoList";
import type { TodoList } from "./types";

/**
 * リストのタイトルを更新する。
 */
export const updateListTitle = (
  lists: TodoList[],
  listId: string,
  title: string,
): TodoList[] => updateTodoList(lists, listId, () => ({ title }));

/**
 * リストのアイテム追加位置を更新する。
 */
export const updateListAddItemPosition = (
  lists: TodoList[],
  listId: string,
  position: "last" | "first",
): TodoList[] =>
  updateTodoList(lists, listId, () => ({ addItemPosition: position }));

/**
 * リストの完了済みアイテムを非表示にする設定を更新する。
 */
export const updateListHideCompleted = (
  lists: TodoList[],
  listId: string,
  hideCompleted: boolean,
): TodoList[] => updateTodoList(lists, listId, () => ({ hideCompleted }));
