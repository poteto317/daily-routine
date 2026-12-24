import { updateTodoList } from "./updateTodoList";
import { updateTodoItem } from "./updateTodoItem";
import type { TodoItemBgColorValue, TodoList } from "./types";

/**
 * アイテムの背景色を更新
 */
export const updateItemBgColorInList = (
  lists: TodoList[],
  listId: string,
  itemId: string,
  bgColor: TodoItemBgColorValue | undefined,
): TodoList[] =>
  updateTodoItem(lists, listId, itemId, (item) => ({ ...item, bgColor }));

/**
 * リスト内の全アイテムの背景色を一括更新し、リストのデフォルト色も更新
 */
export const updateAllItemsBgColorInList = (
  lists: TodoList[],
  listId: string,
  bgColor: TodoItemBgColorValue | undefined,
): TodoList[] =>
  updateTodoList(lists, listId, (list) => ({
    defaultItemBgColor: bgColor,
    items: list.items.map((item) => ({ ...item, bgColor })),
  }));
