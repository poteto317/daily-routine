import {
  persistTodoChange,
  type WithTodoPersistence,
} from "./persistTodoChange";
import { updateTodoItemCategoryInLists } from "./todoItemCategoryDetailActions";

export const updateTodoItemCategoryAndPersist = ({
  lists,
  listId,
  itemId,
  categoryId,
  persist,
}: WithTodoPersistence<Parameters<typeof updateTodoItemCategoryInLists>[0]>) =>
  persistTodoChange(
    updateTodoItemCategoryInLists({
      lists,
      listId,
      itemId,
      categoryId,
    }),
    persist,
  );
