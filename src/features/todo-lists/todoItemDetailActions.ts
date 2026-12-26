import type { TodoListTarget, TodoItemTarget } from "./todoDetailTarget";
import {
  addItemToList,
  toggleItemInList,
  updateItemTitleInList,
} from "./todoListItemContentMutations";
import {
  indentItemInList,
  outdentItemInList,
  reorderItemsInList,
} from "./todoListItemStructureMutations";
import type { InsertBelowTarget } from "./todoListItemInsertBelow";
import { createTodoListItem } from "./todoListFactory";
import type { TodoList } from "./types";

export const addTodoItemToLists = ({
  lists,
  listId,
  title,
  insertBelow,
}: TodoListTarget & {
  title: string;
  insertBelow?: InsertBelowTarget;
}): TodoList[] => {
  const list = lists.find((l) => l.id === listId);
  return addItemToList(
    lists,
    listId,
    createTodoListItem(title, list?.defaultItemBgColor),
    insertBelow,
  );
};

const itemAction =
  (change: typeof toggleItemInList) =>
  ({ lists, listId, itemId }: TodoItemTarget) =>
    change(lists, listId, itemId);

export const toggleTodoItemInLists = itemAction(toggleItemInList);
export const indentTodoItemInLists = itemAction(indentItemInList);
export const outdentTodoItemInLists = itemAction(outdentItemInList);

export const reorderTodoItemsInLists = ({
  lists,
  listId,
  fromIndex,
  toIndex,
}: TodoListTarget & { fromIndex: number; toIndex: number }): TodoList[] => {
  return reorderItemsInList(lists, listId, fromIndex, toIndex);
};

export const updateTodoItemTitleInLists = ({
  lists,
  listId,
  itemId,
  title,
}: TodoItemTarget & { title: string }): TodoList[] => {
  return updateItemTitleInList(lists, listId, itemId, title);
};
