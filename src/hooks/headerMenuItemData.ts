import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";
import type { HeaderTodoList } from "@/hooks/headerTodoList";

type HeaderMenuItemData = {
  visibleFeatures:
    | ReturnType<HeaderMenuDataDeps["getSettings"]>["visibleFeatures"]
    | undefined;
  menuOrder: string[];
  todoListsVisible: boolean;
  todoLists: HeaderTodoList[];
  currentSelectedId: string | null;
  setSelectedTodoListId: HeaderMenuDataDeps["setSelectedTodoListId"];
};

export const getHeaderMenuItemData = (
  isMenuOpen: boolean,
  deps: HeaderMenuDataDeps,
): HeaderMenuItemData => {
  if (!isMenuOpen) {
    return {
      visibleFeatures: undefined,
      menuOrder: [],
      todoListsVisible: true,
      todoLists: [],
      currentSelectedId: null,
      setSelectedTodoListId: deps.setSelectedTodoListId,
    };
  }

  const settings = deps.getSettings();
  const visibleFeatures = settings.visibleFeatures;
  const todoListsVisible = visibleFeatures?.todoLists !== false;

  return {
    visibleFeatures,
    menuOrder: settings.menuOrder ?? [],
    todoListsVisible,
    todoLists: todoListsVisible ? deps.getTodoLists() : [],
    currentSelectedId: todoListsVisible ? deps.getSelectedTodoListId() : null,
    setSelectedTodoListId: deps.setSelectedTodoListId,
  };
};

export type { HeaderMenuItemData };
