import { updateTodoList } from "./updateTodoList";
import { updateTodoItem } from "./updateTodoItem";
import {
  insertItemBelow,
  type InsertBelowTarget,
} from "./todoListItemInsertBelow";
import type { TodoList, TodoListItem } from "./types";

/**
 * リストにアイテムを追加する。
 * `insertBelow` を指定すると、画面で対象のすぐ下に出る位置へ入れる。
 * 指定が無い、または対象が見つからない場合は、`addItemPosition`（"first" / "last"）に
 * 従って先頭または末尾に追加する。
 */
export const addItemToList = (
  lists: TodoList[],
  listId: string,
  item: TodoListItem,
  insertBelow?: InsertBelowTarget,
): TodoList[] =>
  updateTodoList(lists, listId, (list) => {
    const inserted =
      insertBelow && insertItemBelow(list.items, item, insertBelow);
    if (inserted) return { items: inserted };

    return {
      items:
        list.addItemPosition === "first"
          ? [item, ...list.items]
          : [...list.items, item],
    };
  });

/**
 * アイテムの完了状態をトグルする。
 */
export const toggleItemInList = (
  lists: TodoList[],
  listId: string,
  itemId: string,
): TodoList[] =>
  updateTodoItem(lists, listId, itemId, (item) => ({
    ...item,
    isCompleted: !item.isCompleted,
  }));

/**
 * アイテムをリストから削除する。
 */
export const deleteItemFromList = (
  lists: TodoList[],
  listId: string,
  itemId: string,
): TodoList[] =>
  updateTodoList(lists, listId, (list) => ({
    items: list.items.filter((item) => item.id !== itemId),
  }));

/**
 * アイテムのタイトルを更新する。
 */
export const updateItemTitleInList = (
  lists: TodoList[],
  listId: string,
  itemId: string,
  title: string,
): TodoList[] =>
  updateTodoItem(lists, listId, itemId, (item) => ({ ...item, title }));
