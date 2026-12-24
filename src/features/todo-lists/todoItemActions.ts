import type { TodoItemBgColorValue } from "./types";
export type TodoItemActions = {
  onDeleteItemAction: (listId: string, itemId: string, title: string) => void;
  onIndentItemAction: (listId: string, itemId: string) => void;
  onOutdentItemAction: (listId: string, itemId: string) => void;
  onUpdateItemBgColorAction: (
    listId: string,
    itemId: string,
    bgColor: TodoItemBgColorValue | undefined,
  ) => void;
  onUpdateItemCategoryAction: (
    listId: string,
    itemId: string,
    categoryId: string | undefined,
  ) => void;
};
