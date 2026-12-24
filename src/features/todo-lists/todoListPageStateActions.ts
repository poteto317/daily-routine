import {
  persistTodoChange,
  type WithTodoPersistence,
} from "./persistTodoChange";
import {
  updateTodoListAddItemPositionInLists,
  updateTodoListHideCompletedInLists,
} from "./todoListDetailActions";

export const updateTodoListAddItemPositionAndPersist = ({
  lists,
  listId,
  position,
  persist,
}: WithTodoPersistence<
  Parameters<typeof updateTodoListAddItemPositionInLists>[0]
>) =>
  persistTodoChange(
    updateTodoListAddItemPositionInLists({
      lists,
      listId,
      position,
    }),
    persist,
  );

export const updateTodoListHideCompletedAndPersist = ({
  lists,
  listId,
  hideCompleted,
  persist,
}: WithTodoPersistence<
  Parameters<typeof updateTodoListHideCompletedInLists>[0]
>) =>
  persistTodoChange(
    updateTodoListHideCompletedInLists({
      lists,
      listId,
      hideCompleted,
    }),
    persist,
  );
