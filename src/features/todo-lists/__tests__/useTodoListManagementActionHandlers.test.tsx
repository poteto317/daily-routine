import { createList } from "./todoFixtures";
import { act, renderHook } from "@testing-library/react";

jest.mock("../selectedTodoList", () => ({
  setSelectedTodoListId: jest.fn(),
}));

jest.mock("../todoListManagementPersistActions", () => ({
  createManagedTodoListsPersistAction: jest.fn(),
}));

jest.mock("../todoListManagementMutationHandlers", () => ({
  createTodoListCreateHandler: jest.fn(),
  createTodoListDeleteHandler: jest.fn(),
  createTodoListRenameHandler: jest.fn(),
  createTodoListVisibilityToggleHandler: jest.fn(),
}));

jest.mock("../todoListManagementActionHandlersResult", () => ({
  createTodoListManagementActionHandlersResult: jest.fn(),
}));
import { setSelectedTodoListId } from "../selectedTodoList";
import { createTodoListManagementActionHandlersResult } from "../todoListManagementActionHandlersResult";
import { createManagedTodoListsPersistAction } from "../todoListManagementPersistActions";
import {
  createTodoListCreateHandler,
  createTodoListDeleteHandler,
  createTodoListRenameHandler,
  createTodoListVisibilityToggleHandler,
} from "../todoListManagementMutationHandlers";
import { useTodoListManagementActionHandlers } from "../useTodoListManagementActionHandlers";
import texts from "../locales/ja.json";

const baseList = createList();

describe("useTodoListManagementActionHandlers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("action handler を組み立てて openList にも委譲する", () => {
    const persist = jest.fn();
    const handleCreate = jest.fn();
    const handleDelete = jest.fn();
    const handleRename = jest.fn();
    const handleToggleVisibility = jest.fn();
    const navigate = jest.fn();

    (createManagedTodoListsPersistAction as jest.Mock).mockReturnValue(persist);
    (createTodoListCreateHandler as jest.Mock).mockReturnValue(handleCreate);
    (createTodoListDeleteHandler as jest.Mock).mockReturnValue(handleDelete);
    (createTodoListRenameHandler as jest.Mock).mockReturnValue(handleRename);
    (createTodoListVisibilityToggleHandler as jest.Mock).mockReturnValue(
      handleToggleVisibility,
    );
    (
      createTodoListManagementActionHandlersResult as jest.Mock
    ).mockImplementation((value) => value);

    const params = {
      lists: [baseList],
      titleInput: "買い物",
      setLists: jest.fn(),
      closeForm: jest.fn(),
      navigate,
    };

    const { result } = renderHook(() =>
      useTodoListManagementActionHandlers(params),
    );

    act(() => {
      result.current.handleCreate();
      result.current.handleDelete(baseList);
      result.current.handleRename("list-1", "Work");
      result.current.handleToggleVisibility(baseList);
      result.current.openList("list-1");
    });

    expect(createManagedTodoListsPersistAction).toHaveBeenCalledWith({
      setLists: params.setLists,
    });
    expect(createTodoListCreateHandler).toHaveBeenCalledWith({
      lists: params.lists,
      titleInput: "買い物",
      persist,
      closeForm: params.closeForm,
    });
    expect(createTodoListVisibilityToggleHandler).toHaveBeenCalledWith({
      lists: params.lists,
      persist,
    });
    expect(createTodoListRenameHandler).toHaveBeenCalledWith({
      lists: params.lists,
      persist,
    });
    expect(createTodoListDeleteHandler).toHaveBeenCalledWith(
      expect.objectContaining({
        lists: params.lists,
        persist,
        onRestored: params.setLists,
      }),
    );
    expect(createTodoListManagementActionHandlersResult).toHaveBeenCalledWith({
      handleCreate,
      handleDelete,
      handleRename,
      handleToggleVisibility,
      openList: expect.any(Function),
    });

    const deleteHandlerArgs = (createTodoListDeleteHandler as jest.Mock).mock
      .calls[0][0];
    expect(deleteHandlerArgs.buildDeletedMessage(baseList)).toBe(
      texts.management.deletedTemplate.replace("{title}", "Inbox"),
    );

    expect(handleCreate).toHaveBeenCalled();
    expect(handleDelete).toHaveBeenCalledWith(baseList);
    expect(handleRename).toHaveBeenCalledWith("list-1", "Work");
    expect(handleToggleVisibility).toHaveBeenCalledWith(baseList);
    expect(setSelectedTodoListId).toHaveBeenCalledWith("list-1");
    expect(navigate).toHaveBeenCalledWith("todo-lists");
  });

  it("置換の特殊な文字を含むリスト名も、削除のメッセージにそのまま入る", () => {
    renderHook(() =>
      useTodoListManagementActionHandlers({
        lists: [baseList],
        titleInput: "",
        setLists: jest.fn(),
        closeForm: jest.fn(),
        navigate: jest.fn(),
      }),
    );

    const { buildDeletedMessage } = (createTodoListDeleteHandler as jest.Mock)
      .mock.calls[0][0];
    expect(buildDeletedMessage({ ...baseList, title: "A$&B$'C" })).toContain(
      "A$&B$'C",
    );
  });
});
