import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";

export const createMenuDataDeps = (): HeaderMenuDataDeps => ({
  getSettings: jest.fn(),
  getTodoLists: jest.fn(() => []),
  getSelectedTodoListId: jest.fn(() => null),
  setSelectedTodoListId: jest.fn(),
});
