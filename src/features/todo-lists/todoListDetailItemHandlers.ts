import { normalizeTitle } from "./todoListTitleNormalization";
import type { InsertBelowTarget } from "./todoListItemInsertBelow";
import type { PersistTodoLists, TodoList, TodoListItem } from "./types";
import {
  cutTodoItemsAndPersist,
  pasteTodoItemsAndPersist,
} from "./todoListCutPastePersistActions";
import { deleteTodoItemAndPersist } from "./todoListDeletePersistActions";
import {
  addTodoItemAndPersist,
  indentTodoItemAndPersist,
  outdentTodoItemAndPersist,
  reorderTodoItemsAndPersist,
  toggleTodoItemAndPersist,
  updateTodoItemTitleAndPersist,
} from "./todoItemPageStateActions";

type TodoListsHandlerArgs = {
  lists: TodoList[];
  persist: PersistTodoLists;
};

export const createAddTodoItemHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, title: string, insertBelow?: InsertBelowTarget) => {
    addTodoItemAndPersist({
      lists,
      listId,
      title,
      ...(insertBelow !== undefined && { insertBelow }),
      persist,
    });
  };
};

const createItemHandler =
  (action: typeof toggleTodoItemAndPersist) =>
  ({ lists, persist }: TodoListsHandlerArgs) =>
  (listId: string, itemId: string) => {
    action({ lists, listId, itemId, persist });
  };

export const createToggleTodoItemHandler = createItemHandler(
  toggleTodoItemAndPersist,
);

export const createDeleteTodoItemHandler = ({
  lists,
  persist,
  deleteItemConfirmTemplate,
}: TodoListsHandlerArgs & {
  deleteItemConfirmTemplate: (title: string) => string;
}) => {
  return (listId: string, itemId: string, title: string) => {
    deleteTodoItemAndPersist({
      lists,
      listId,
      itemId,
      message: deleteItemConfirmTemplate(title),
      persist,
    });
  };
};

export const createIndentTodoItemHandler = createItemHandler(
  indentTodoItemAndPersist,
);

export const createOutdentTodoItemHandler = createItemHandler(
  outdentTodoItemAndPersist,
);

export const createReorderTodoItemsHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, fromIndex: number, toIndex: number) => {
    reorderTodoItemsAndPersist({ lists, listId, fromIndex, toIndex, persist });
  };
};

export const createUpdateTodoItemTitleHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, itemId: string, title: string) => {
    const normalized = normalizeTitle(title);
    if (!normalized) return;
    updateTodoItemTitleAndPersist({
      lists,
      listId,
      itemId,
      title: normalized,
      persist,
    });
  };
};

export const createCutTodoItemsHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, itemIds: ReadonlySet<string>): TodoListItem[] => {
    return cutTodoItemsAndPersist({ lists, listId, itemIds, persist });
  };
};

export const createPasteTodoItemsHandler = ({
  lists,
  persist,
}: TodoListsHandlerArgs) => {
  return (listId: string, items: TodoListItem[]) => {
    pasteTodoItemsAndPersist({ lists, listId, items, persist });
  };
};
