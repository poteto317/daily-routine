import type { TodoList, TodoListItem, TodoCategory } from "../types";

export const list = (
  id: string,
  overrides: Partial<TodoList> = {},
): TodoList => ({
  id,
  title: id,
  items: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

export const createSortCategories = (): TodoCategory[] => [
  { id: "cat-work", name: "仕事", createdAt: "2026-01-01T00:00:00.000Z" },
  {
    id: "cat-private",
    name: "プライベート",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

export const item = (
  id: string,
  overrides: Partial<TodoListItem> = {},
): TodoListItem => ({
  id,
  title: id,
  isCompleted: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

export const indentedItem = (
  id: string,
  indent: number,
  isCompleted = false,
): TodoListItem => ({
  id,
  title: id,
  isCompleted,
  createdAt: "",
  indent,
});
