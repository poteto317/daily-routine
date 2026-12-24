import {
  persistTodoChange,
  type WithTodoPersistence,
} from "./persistTodoChange";
import {
  updateTodoItemBgColorInLists,
  updateAllTodoItemsBgColorInLists,
} from "./todoItemBgColorDetailActions";

export const updateTodoItemBgColorAndPersist = ({
  lists,
  listId,
  itemId,
  bgColor,
  persist,
}: WithTodoPersistence<Parameters<typeof updateTodoItemBgColorInLists>[0]>) =>
  persistTodoChange(
    updateTodoItemBgColorInLists({
      lists,
      listId,
      itemId,
      bgColor,
    }),
    persist,
  );

export const updateAllTodoItemsBgColorAndPersist = ({
  lists,
  listId,
  bgColor,
  persist,
}: WithTodoPersistence<
  Parameters<typeof updateAllTodoItemsBgColorInLists>[0]
>) =>
  persistTodoChange(
    updateAllTodoItemsBgColorInLists({
      lists,
      listId,
      bgColor,
    }),
    persist,
  );
