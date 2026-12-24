import type { TodoItemTarget } from "./todoDetailTarget";
import {
  persistTodoChange,
  type WithTodoPersistence,
} from "./persistTodoChange";
import {
  addTodoItemToLists,
  indentTodoItemInLists,
  outdentTodoItemInLists,
  reorderTodoItemsInLists,
  toggleTodoItemInLists,
  updateTodoItemTitleInLists,
} from "./todoItemDetailActions";

export const addTodoItemAndPersist = ({
  lists,
  listId,
  title,
  insertAfterIndex,
  persist,
}: WithTodoPersistence<Parameters<typeof addTodoItemToLists>[0]>) =>
  persistTodoChange(
    addTodoItemToLists({
      lists,
      listId,
      title,
      insertAfterIndex,
    }),
    persist,
  );

const persistItemAction =
  (action: typeof toggleTodoItemInLists) =>
  ({ lists, listId, itemId, persist }: WithTodoPersistence<TodoItemTarget>) =>
    persistTodoChange(action({ lists, listId, itemId }), persist);

export const toggleTodoItemAndPersist = persistItemAction(
  toggleTodoItemInLists,
);
export const indentTodoItemAndPersist = persistItemAction(
  indentTodoItemInLists,
);
export const outdentTodoItemAndPersist = persistItemAction(
  outdentTodoItemInLists,
);

export const reorderTodoItemsAndPersist = ({
  lists,
  listId,
  fromIndex,
  toIndex,
  persist,
}: WithTodoPersistence<Parameters<typeof reorderTodoItemsInLists>[0]>) =>
  persistTodoChange(
    reorderTodoItemsInLists({
      lists,
      listId,
      fromIndex,
      toIndex,
    }),
    persist,
  );

export const updateTodoItemTitleAndPersist = ({
  lists,
  listId,
  itemId,
  title,
  persist,
}: WithTodoPersistence<Parameters<typeof updateTodoItemTitleInLists>[0]>) =>
  persistTodoChange(
    updateTodoItemTitleInLists({
      lists,
      listId,
      itemId,
      title,
    }),
    persist,
  );
