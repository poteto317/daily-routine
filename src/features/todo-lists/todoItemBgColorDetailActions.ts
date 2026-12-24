import type { TodoListTarget, TodoItemTarget } from "./todoDetailTarget";
import type { TodoItemBgColorValue, TodoList } from "./types";
import {
  updateItemBgColorInList,
  updateAllItemsBgColorInList,
} from "./todoItemBgColorHelpers";

export const updateTodoItemBgColorInLists = ({
  lists,
  listId,
  itemId,
  bgColor,
}: TodoItemTarget & {
  bgColor: TodoItemBgColorValue | undefined;
}): TodoList[] => {
  return updateItemBgColorInList(lists, listId, itemId, bgColor);
};

export const updateAllTodoItemsBgColorInLists = ({
  lists,
  listId,
  bgColor,
}: TodoListTarget & {
  bgColor: TodoItemBgColorValue | undefined;
}): TodoList[] => {
  return updateAllItemsBgColorInList(lists, listId, bgColor);
};
