import type { HeaderTodoList } from "@/hooks/headerTodoList";
import type { HeaderMenuItem } from "@/hooks/headerMenuItemTypes";

export const TODO_LIST_MENU_ID_PREFIX = "todo-list-";

/** TodoリストのIDをヘッダーメニュー用IDへ変換する。 */
export const toTodoListMenuItemId = (listId: string): string =>
  `${TODO_LIST_MENU_ID_PREFIX}${listId}`;

export const toTodoMenuItem = ({ id, title }: HeaderTodoList) => ({
  id: toTodoListMenuItemId(id),
  label: title,
  icon: "✅",
});

type BuildDynamicTodoMenuItemsParams = {
  isMenuOpen: boolean;
  todoListsVisible: boolean;
  todoLists: HeaderTodoList[];
  currentSelectedId: string | null;
  setSelectedTodoListId: (id: string) => void;
};

export const buildDynamicTodoMenuItems = ({
  isMenuOpen,
  todoListsVisible,
  todoLists,
  currentSelectedId,
  setSelectedTodoListId,
}: BuildDynamicTodoMenuItemsParams): HeaderMenuItem[] => {
  if (!isMenuOpen || !todoListsVisible) return [];

  return todoLists
    .filter((list) => !list.isHidden)
    .map((list) => ({
      ...toTodoMenuItem(list),
      route: "todo-lists" as const,
      isActive: list.id === currentSelectedId,
      onBeforeNavigate: () => setSelectedTodoListId(list.id),
    }));
};
