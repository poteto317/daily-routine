import {
  persistTodoChange,
  type WithTodoPersistence,
} from "./persistTodoChange";
import { updateTodoListTitleInLists } from "./todoListDetailActions";

export const updateTodoListTitleAndPersist = ({
  lists,
  listId,
  title,
  persist,
}: WithTodoPersistence<Parameters<typeof updateTodoListTitleInLists>[0]>) =>
  persistTodoChange(
    updateTodoListTitleInLists({ lists, listId, title }),
    persist,
  );
