import type { TodoCategory, TodoList } from "./types";
import { createTodoListDetailViewStateResult } from "./todoListDetailViewStateResult";
import { useTodoListDetailComputedState } from "./useTodoListDetailComputedState";
import { useTodoListDetailEditingState } from "./useTodoListDetailEditingState";

type UseTodoListDetailViewStateParams = {
  list: TodoList;
  categories: TodoCategory[];
  onUpdateItemTitle: (listId: string, itemId: string, title: string) => void;
  onUpdateListTitle: (listId: string, title: string) => void;
  onUpdateListHideCompleted: (listId: string, hideCompleted: boolean) => void;
};

export const useTodoListDetailViewState = ({
  list,
  categories,
  onUpdateItemTitle,
  onUpdateListTitle,
  onUpdateListHideCompleted,
}: UseTodoListDetailViewStateParams) => {
  const detailComputed = useTodoListDetailComputedState({
    list,
    categories,
    onUpdateListHideCompleted,
  });
  const detailEditing = useTodoListDetailEditingState({
    listId: list.id,
    listTitle: list.title,
    onUpdateItemTitle,
    onUpdateListTitle,
  });

  return createTodoListDetailViewStateResult({
    detailComputed,
    detailEditing,
  });
};
