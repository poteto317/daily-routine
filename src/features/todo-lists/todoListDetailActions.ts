import type { TodoListTarget } from "./todoDetailTarget";
import {
  updateListAddItemPosition,
  updateListHideCompleted,
  updateListTitle,
} from "./todoListMutations";
import type { TodoList } from "./types";

export const updateTodoListTitleInLists = ({
  lists,
  listId,
  title,
}: TodoListTarget & { title: string }): TodoList[] => {
  return updateListTitle(lists, listId, title);
};

export const updateTodoListAddItemPositionInLists = ({
  lists,
  listId,
  position,
}: TodoListTarget & { position: "last" | "first" }): TodoList[] => {
  return updateListAddItemPosition(lists, listId, position);
};

export const updateTodoListHideCompletedInLists = ({
  lists,
  listId,
  hideCompleted,
}: TodoListTarget & { hideCompleted: boolean }): TodoList[] => {
  return updateListHideCompleted(lists, listId, hideCompleted);
};
