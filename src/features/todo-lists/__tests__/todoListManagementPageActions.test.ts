import {
  checkListPersistence,
  checkListMutations,
} from "./listManagementCases";

import {
  createManagedTodoListsPersistAction,
  createTodoListCreateHandler,
  createTodoListDeleteHandler,
  createTodoListFormCloseAction,
  createTodoListFormOpenAction,
  createTodoListVisibilityToggleHandler,
} from "../todoListManagementPageActions";

jest.mock("../sync", () => ({
  saveTodoListsToLocal: jest.fn(),
}));

jest.mock("../todoListCrudPersistActions", () => ({
  createClosedTodoListFormState: jest.fn(),
  createTodoListAndPersist: jest.fn(),
  deleteTodoListAndPersist: jest.fn(),
  persistManagedTodoLists: jest.fn(),
  toggleTodoListVisibilityAndPersist: jest.fn(),
}));

jest.mock("../todoListManagementFormState", () => ({
  createClosedTodoListFormState: jest.fn(),
}));

import { createClosedTodoListFormState } from "../todoListManagementFormState";

describe("todoListManagementPageActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  checkListPersistence({ createManagedTodoListsPersistAction });

  it("フォーム open/close action を構築する", () => {
    const setShowForm = jest.fn();
    const setTitleInput = jest.fn();
    (createClosedTodoListFormState as jest.Mock).mockReturnValue({
      showForm: false,
      titleInput: "",
    });

    createTodoListFormOpenAction({ setShowForm })();
    expect(setShowForm).toHaveBeenCalledWith(true);

    createTodoListFormCloseAction({ setShowForm, setTitleInput })();
    expect(setTitleInput).toHaveBeenCalledWith("");
    expect(setShowForm).toHaveBeenLastCalledWith(false);
  });

  checkListMutations({
    createTodoListCreateHandler,
    createTodoListDeleteHandler,
    createTodoListVisibilityToggleHandler,
  });
});
