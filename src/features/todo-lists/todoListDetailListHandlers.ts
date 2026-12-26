import { normalizeTitle } from "./todoListTitleNormalization";
import type { PersistTodoLists, TodoList } from "./types";
import { updateTodoListTitleAndPersist } from "./todoListTitleUpdatePersistAction";
import {
  updateTodoListAddItemPositionAndPersist,
  updateTodoListHideCompletedAndPersist,
} from "./todoListPageStateActions";

type TodoListsHandlerArgs = {
  lists: TodoList[];
  persist: PersistTodoLists;
};

export const createUpdateListTitleHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, title: string) => {
    const normalized = normalizeTitle(title);
    if (!normalized) return;
    updateTodoListTitleAndPersist({
      lists,
      listId,
      title: normalized,
      persist,
    });
  };
};

export const createUpdateListAddItemPositionHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, position: "last" | "first") => {
    updateTodoListAddItemPositionAndPersist({
      lists,
      listId,
      position,
      persist,
    });
  };
};

export const createUpdateListHideCompletedHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, hideCompleted: boolean) => {
    updateTodoListHideCompletedAndPersist({
      lists,
      listId,
      hideCompleted,
      persist,
    });
  };
};
