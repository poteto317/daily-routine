import { createList } from "./todoFixtures";
import { saveTodoListsToLocal } from "../sync";
import { persistManagedTodoLists } from "../todoListCrudPersistActions";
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

  it("永続化 action が state と storage 保存を委譲する", () => {
    const setLists = jest.fn();
    const nextLists = [createList()];

    createManagedTodoListsPersistAction({ setLists })(nextLists);

    expect(persistManagedTodoLists).toHaveBeenCalledWith({
      nextLists,
      setLists,
      saveLists: saveTodoListsToLocal,
    });
  });
});
