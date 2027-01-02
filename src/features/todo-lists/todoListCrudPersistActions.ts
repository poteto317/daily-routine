import { deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_TODO_LISTS } from "./storageKeys";
import type { PersistTodoLists, TodoList } from "./types";
import {
  addTodoList,
  removeTodoList,
  toggleTodoListVisibility,
} from "./management";
import { updateListTitle } from "./todoListMutations";

type PersistTodoListsArgs = {
  nextLists: TodoList[];
  setLists: PersistTodoLists;
  saveLists: PersistTodoLists;
};

type CreateTodoListArgs = {
  lists: TodoList[];
  titleInput: string;
  persist: PersistTodoLists;
};

type DeleteTodoListArgs = {
  lists: TodoList[];
  list: TodoList;
  message: string;
  persist: PersistTodoLists;
  /** 元に戻したリストを画面に出す */
  onRestored: PersistTodoLists;
};

export const persistManagedTodoLists = ({
  nextLists,
  setLists,
  saveLists,
}: PersistTodoListsArgs): void => {
  setLists(nextLists);
  saveLists(nextLists);
};

export const createTodoListAndPersist = ({
  lists,
  titleInput,
  persist,
}: CreateTodoListArgs): TodoList[] | null => {
  const nextLists = addTodoList(lists, titleInput);
  if (nextLists === lists) {
    return null;
  }

  persist(nextLists);
  return nextLists;
};

export const toggleTodoListVisibilityAndPersist = (
  lists: TodoList[],
  listId: string,
  persist: PersistTodoLists,
): TodoList[] => {
  const nextLists = toggleTodoListVisibility(lists, listId);
  persist(nextLists);
  return nextLists;
};

export const deleteTodoListAndPersist = ({
  lists,
  list,
  message,
  persist,
  onRestored,
}: DeleteTodoListArgs): TodoList[] => {
  const nextLists = removeTodoList(lists, list.id);
  deleteWithUndo({
    key: STORAGE_KEY_TODO_LISTS,
    message,
    remove: () => persist(nextLists),
    onRestored,
  });
  return nextLists;
};

export const renameTodoListAndPersist = (
  lists: TodoList[],
  listId: string,
  title: string,
  persist: PersistTodoLists,
): TodoList[] => {
  const nextLists = updateListTitle(lists, listId, title);
  persist(nextLists);
  return nextLists;
};
