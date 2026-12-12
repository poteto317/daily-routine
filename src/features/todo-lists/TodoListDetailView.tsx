"use client";

import { CardPanel } from "@/components";
import type { ReactNode } from "react";
import type {
  TodoCategory,
  TodoItemBgColorValue,
  TodoList,
  TodoListItem,
} from "./types";
import { useTodoListDetailViewComposition } from "./useTodoListDetailViewComposition";
import { toTodoListDetailCompositionParams } from "./toTodoListDetailCompositionParams";
import { mapTodoListDetailViewSections } from "./mapTodoListDetailViewSections";
import { TodoListDetailChrome } from "./TodoListDetailChrome";
import { TodoListDetailBody } from "./TodoListDetailBody";

export type TodoListDetailViewProps = {
  list: TodoList;
  categories: TodoCategory[];
  clipboardItems: TodoListItem[];
  onAddItemAction: (
    listId: string,
    title: string,
    insertAfterIndex?: number,
  ) => void;
  onToggleItemAction: (listId: string, itemId: string) => void;
  onDeleteItemAction: (listId: string, itemId: string, title: string) => void;
  onIndentItemAction: (listId: string, itemId: string) => void;
  onOutdentItemAction: (listId: string, itemId: string) => void;
  onReorderItemsAction: (
    listId: string,
    fromIndex: number,
    toIndex: number,
  ) => void;
  onUpdateItemTitleAction: (
    listId: string,
    itemId: string,
    title: string,
  ) => void;
  onUpdateListTitleAction: (listId: string, title: string) => void;
  onUpdateItemBgColorAction: (
    listId: string,
    itemId: string,
    bgColor: TodoItemBgColorValue | undefined,
  ) => void;
  onUpdateAllItemsBgColorAction: (
    listId: string,
    bgColor: TodoItemBgColorValue | undefined,
  ) => void;
  onCutItemsAction: (
    listId: string,
    itemIds: ReadonlySet<string>,
  ) => TodoListItem[];
  onPasteItemsAction: (listId: string, items: TodoListItem[]) => void;
  onSetClipboardAction: (items: TodoListItem[]) => void;
  onClearClipboardAction: () => void;
  onUpdateListAddItemPositionAction: (
    listId: string,
    position: "last" | "first",
  ) => void;
  onUpdateListHideCompletedAction: (
    listId: string,
    hideCompleted: boolean,
  ) => void;
  onUpdateItemCategoryAction: (
    listId: string,
    itemId: string,
    categoryId: string | undefined,
  ) => void;
  historyControls?: ReactNode;
};

/** 外枠を持ち、composition と mapper の結果を Chrome / Body に渡す。 */
export const TodoListDetailView = (props: TodoListDetailViewProps) => {
  const composition = useTodoListDetailViewComposition(
    toTodoListDetailCompositionParams(props),
  );
  const sections = mapTodoListDetailViewSections(composition, props);

  return (
    <div className="min-h-screen bg-linear-to-br from-teal-50 to-cyan-100 dark:from-slate-400 dark:to-slate-300">
      <main className="max-w-2xl mx-auto px-4 py-8">
        <CardPanel>
          <TodoListDetailChrome {...sections.chrome} />
          <TodoListDetailBody {...sections.body} />
        </CardPanel>
      </main>
    </div>
  );
};
