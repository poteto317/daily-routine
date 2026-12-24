import type { TodoItemTarget } from "./todoDetailTarget";
import type { TodoList } from "./types";
import { updateItemCategoryInList } from "./todoItemCategoryHelpers";

export const updateTodoItemCategoryInLists = ({
  lists,
  listId,
  itemId,
  categoryId,
}: TodoItemTarget & { categoryId: string | undefined }): TodoList[] => {
  return updateItemCategoryInList(lists, listId, itemId, categoryId);
};
