import type { TodoList, TodoListItem } from "./types";
import { updateTodoList } from "./updateTodoList";

/** 項目が見つからない場合も、従来どおり対象リストの更新時刻を進める。 */
export const updateTodoItem = (
  lists: TodoList[],
  listId: string,
  itemId: string,
  update: (item: TodoListItem) => TodoListItem,
): TodoList[] =>
  updateTodoList(lists, listId, (list) => ({
    items: list.items.map((item) => (item.id === itemId ? update(item) : item)),
  }));
