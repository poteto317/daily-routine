"use client";

import { TodoListSortableItems } from "./TodoListSortableItems";
import { TodoListAddForm } from "./TodoListAddForm";
import type { TodoListDetailBodyProps } from "./mapTodoListDetailViewSections";

/** アイテム一覧と追加フォームをこの順で表示する。 */
export const TodoListDetailBody = ({
  sortableItems,
  addForm,
}: TodoListDetailBodyProps) => (
  <>
    <TodoListSortableItems {...sortableItems} />
    <TodoListAddForm {...addForm} />
  </>
);
