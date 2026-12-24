import type { PersistTodoCategories, TodoCategory } from "./types";
import type { TodoItemBgColorValue } from "./todoItemBgColor";
import {
  addTodoCategory,
  removeTodoCategory,
  renameTodoCategory,
  reorderTodoCategories,
  updateTodoCategoryColor,
} from "./todoCategoryMutations";
import {
  type RenameCategoryParams,
  type DeleteCategoryParams,
  persistIfChanged,
  renameCategoryAndPersist,
  deleteCategoryAndPersist,
} from "@/lib/categoryPersistence";

export type { ConfirmDelete } from "@/lib/categoryPersistence";

export const createTodoCategoryAndPersist = (params: {
  categories: TodoCategory[];
  nameInput: string;
  color?: TodoItemBgColorValue;
  persist: PersistTodoCategories;
}): TodoCategory[] | null => {
  const { categories, nameInput, color, persist } = params;
  const nextCategories = addTodoCategory(categories, nameInput, color);

  return persistIfChanged(categories, nextCategories, persist);
};

export const renameTodoCategoryAndPersist = (
  params: RenameCategoryParams<TodoCategory>,
): TodoCategory[] | null =>
  renameCategoryAndPersist(params, renameTodoCategory);

export const updateTodoCategoryColorAndPersist = (params: {
  categories: TodoCategory[];
  categoryId: string;
  color: TodoItemBgColorValue | undefined;
  persist: PersistTodoCategories;
}): TodoCategory[] | null => {
  const { categories, categoryId, color, persist } = params;
  const currentCategory = categories.find(
    (category) => category.id === categoryId,
  );
  if (!currentCategory || currentCategory.color === color) {
    return null;
  }

  const nextCategories = updateTodoCategoryColor(categories, categoryId, color);
  persist(nextCategories);
  return nextCategories;
};

export const reorderTodoCategoriesAndPersist = (params: {
  categories: TodoCategory[];
  fromIndex: number;
  toIndex: number;
  persist: PersistTodoCategories;
}): TodoCategory[] | null => {
  const { categories, fromIndex, toIndex, persist } = params;
  const nextCategories = reorderTodoCategories(categories, fromIndex, toIndex);

  return persistIfChanged(categories, nextCategories, persist);
};

export const deleteTodoCategoryAndPersist = (
  params: DeleteCategoryParams<TodoCategory>,
): TodoCategory[] | null =>
  deleteCategoryAndPersist(params, removeTodoCategory);
