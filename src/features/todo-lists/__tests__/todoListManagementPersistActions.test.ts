import { checkListPersistence } from "./listManagementCases";

import { createManagedTodoListsPersistAction } from "../todoListManagementPersistActions";

jest.mock("../sync", () => ({
  saveTodoListsToLocal: jest.fn(),
}));

jest.mock("../todoListCrudPersistActions", () => ({
  persistManagedTodoLists: jest.fn(),
}));

describe("todoListManagementPersistActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  checkListPersistence({ createManagedTodoListsPersistAction });
});
