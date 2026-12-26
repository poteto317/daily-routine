import { getItemIndentLevel } from "./todoListItemIndentLevel";
import type { TodoList, TodoListItem } from "./types";
import { updateTodoList } from "./updateTodoList";

/**
 * 指定アイテムをリストから切り取る
 */
export const cutItemsFromList = (
  lists: TodoList[],
  listId: string,
  itemIds: ReadonlySet<string>,
): { updatedLists: TodoList[]; cutItems: TodoListItem[] } => {
  const cutItems: TodoListItem[] = [];
  const updatedLists = lists.map((list) => {
    if (list.id !== listId) return list;
    const remainingItems: TodoListItem[] = [];

    for (const item of list.items) {
      if (itemIds.has(item.id)) {
        cutItems.push(item);
      } else {
        remainingItems.push(item);
      }
    }

    if (cutItems.length === 0) return list;

    return {
      ...list,
      items: remainingItems,
      updatedAt: new Date().toISOString(),
    };
  });
  return { updatedLists, cutItems };
};

/**
 * アイテムのインデントを正規化する（最小インデントを0に合わせ、相対差を維持）
 */
const normalizeItemIndents = (items: TodoListItem[]): TodoListItem[] => {
  if (items.length === 0) return items;
  const minIndent = items.reduce(
    (min, item) => Math.min(min, getItemIndentLevel(item)),
    Infinity,
  );
  if (minIndent === 0) return items;
  return items.map((item) => ({
    ...item,
    indent: getItemIndentLevel(item) - minIndent,
  }));
};

/**
 * アイテムをリストに貼り付ける（インデントを正規化）
 */
export const pasteItemsToList = (
  lists: TodoList[],
  listId: string,
  items: TodoListItem[],
): TodoList[] => {
  if (items.length === 0) return lists;
  const normalizedItems = normalizeItemIndents(items);
  return updateTodoList(lists, listId, (list) => ({
    items: [...list.items, ...normalizedItems],
  }));
};
