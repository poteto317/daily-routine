import type { TodoList, TodoListItem } from "../types";
export const createItem = (
  overrides: Partial<TodoListItem> = {},
): TodoListItem => ({
  id: "item-1",
  title: "Task",
  isCompleted: false,
  createdAt: "2026-03-07T00:00:00.000Z",
  ...overrides,
});

export const createList = (overrides: Partial<TodoList> = {}): TodoList => ({
  id: "list-1",
  title: "Inbox",
  items: [],
  createdAt: "2026-03-07T00:00:00.000Z",
  updatedAt: "2026-03-07T00:00:00.000Z",
  ...overrides,
});

export const createNamedList = (overrides: Partial<TodoList> = {}) =>
  createList({ title: "List 1", ...overrides });

export const createTaskList = (id = "list-1", title = "Inbox") =>
  createList({
    id,
    title,
    items: [
      createItem({ title: "Task 1" }),
      createItem({ id: "item-2", title: "Task 2" }),
    ],
  });

export const createHistoryList = (id: string): TodoList => ({
  id,
  title: `List ${id}`,
  items: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

export const createSelectableItem = (id: string): TodoListItem => ({
  id,
  title: `item-${id}`,
  isCompleted: false,
  createdAt: "2024-01-01T00:00:00.000Z",
});
