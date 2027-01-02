import { deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_TODO_LISTS } from "./storageKeys";
import { deleteItemFromList } from "./todoListItemContentMutations";
import type { PersistTodoLists, TodoList } from "./types";

type DeleteTodoItemArgs = {
  lists: TodoList[];
  listId: string;
  itemId: string;
  message: string;
  persist: PersistTodoLists;
};

/** アイテムを削除して保存する。元に戻したときも、編集の履歴に 1 つの操作として残す */
export const deleteTodoItemAndPersist = ({
  lists,
  listId,
  itemId,
  message,
  persist,
}: DeleteTodoItemArgs): TodoList[] => {
  const nextLists = deleteItemFromList(lists, listId, itemId);
  deleteWithUndo<TodoList[]>({
    key: STORAGE_KEY_TODO_LISTS,
    message,
    remove: () => persist(nextLists),
    onRestored: persist,
  });
  return nextLists;
};
