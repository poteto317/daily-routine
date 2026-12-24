import { checkListMutations } from "./listManagementCases";
import { createList } from "./todoFixtures";
import { renameTodoListAndPersist } from "../todoListCrudPersistActions";
import {
  createTodoListCreateHandler,
  createTodoListDeleteHandler,
  createTodoListRenameHandler,
  createTodoListVisibilityToggleHandler,
} from "../todoListManagementMutationHandlers";
import { normalizeTitle } from "../todoListTitleNormalization";

jest.mock("../todoListCrudPersistActions", () => ({
  createTodoListAndPersist: jest.fn(),
  deleteTodoListAndPersist: jest.fn(),
  renameTodoListAndPersist: jest.fn(),
  toggleTodoListVisibilityAndPersist: jest.fn(),
}));

jest.mock("../todoListTitleNormalization", () => ({
  normalizeTitle: jest.fn(),
}));

const baseList = createList();

describe("todoListManagementMutationHandlers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const real = jest.requireActual<
      typeof import("../todoListTitleNormalization")
    >("../todoListTitleNormalization");
    (normalizeTitle as jest.Mock).mockImplementation(real.normalizeTitle);
  });

  checkListMutations({
    createTodoListCreateHandler,
    createTodoListDeleteHandler,
    createTodoListVisibilityToggleHandler,
  });

  it("rename handler が空白を trim して空文字を除外する", () => {
    const persist = jest.fn();

    createTodoListRenameHandler({
      lists: [baseList],
      persist,
    })("list-1", "  Work  ");

    expect(renameTodoListAndPersist).toHaveBeenCalledWith(
      [baseList],
      "list-1",
      "Work",
      persist,
    );

    createTodoListRenameHandler({
      lists: [baseList],
      persist,
    })("list-1", "   ");

    expect(renameTodoListAndPersist).toHaveBeenCalledTimes(1);
  });

  it("rename handler は normalizeTitle に委譲する", () => {
    const persist = jest.fn();
    (normalizeTitle as jest.Mock).mockReturnValue("NormalizedTitle");

    createTodoListRenameHandler({
      lists: [baseList],
      persist,
    })("list-1", "  raw title  ");

    expect(normalizeTitle).toHaveBeenCalledWith("  raw title  ");
    expect(renameTodoListAndPersist).toHaveBeenCalledWith(
      [baseList],
      "list-1",
      "NormalizedTitle",
      persist,
    );
  });

  it("normalizeTitle が null を返すと renameTodoListAndPersist を呼ばない", () => {
    const persist = jest.fn();
    (normalizeTitle as jest.Mock).mockReturnValue(null);

    createTodoListRenameHandler({
      lists: [baseList],
      persist,
    })("list-1", "   ");

    expect(renameTodoListAndPersist).not.toHaveBeenCalled();
  });
});
