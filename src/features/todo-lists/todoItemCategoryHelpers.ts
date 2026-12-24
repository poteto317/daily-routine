import { updateTodoItem } from "./updateTodoItem";
import type { TodoList } from "./types";

/**
 * アイテムに割り当てるカテゴリを更新する。undefined を渡すと未分類にする。
 */
export const updateItemCategoryInList = (
  lists: TodoList[],
  listId: string,
  itemId: string,
  categoryId: string | undefined,
): TodoList[] =>
  updateTodoItem(lists, listId, itemId, (item) => ({ ...item, categoryId }));
