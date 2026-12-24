import { createList } from "./todoFixtures";
import {
  createTodoListAndPersist,
  deleteTodoListAndPersist,
  persistManagedTodoLists,
  toggleTodoListVisibilityAndPersist,
} from "../todoListCrudPersistActions";

import { saveTodoListsToLocal } from "../sync";

export const checkListMutations = ({
  createTodoListCreateHandler,
  createTodoListDeleteHandler,
  createTodoListVisibilityToggleHandler,
}: Pick<
  typeof import("../todoListManagementMutationHandlers"),
  | "createTodoListCreateHandler"
  | "createTodoListDeleteHandler"
  | "createTodoListVisibilityToggleHandler"
>) => {
  const baseList = createList();
  it("作成 handler が成功時のみ close を呼ぶ", () => {
    const persist = jest.fn();
    const closeForm = jest.fn();
    const nextLists = [
      baseList,
      { ...baseList, id: "list-2", title: "買い物" },
    ];
    (createTodoListAndPersist as jest.Mock).mockReturnValueOnce(nextLists);

    expect(
      createTodoListCreateHandler({
        lists: [baseList],
        titleInput: "買い物",
        persist,
        closeForm,
      })(),
    ).toEqual(nextLists);

    expect(createTodoListAndPersist).toHaveBeenCalledWith({
      lists: [baseList],
      titleInput: "買い物",
      persist,
    });
    expect(closeForm).toHaveBeenCalled();

    (createTodoListAndPersist as jest.Mock).mockReturnValueOnce(null);
    expect(
      createTodoListCreateHandler({
        lists: [baseList],
        titleInput: "",
        persist,
        closeForm,
      })(),
    ).toBeNull();
  });
  it("表示切替と削除 handler を構築する", () => {
    const persist = jest.fn();
    const buildDeleteMessage = jest.fn(() => "delete?");

    createTodoListVisibilityToggleHandler({
      lists: [baseList],
      persist,
    })(baseList);

    expect(toggleTodoListVisibilityAndPersist).toHaveBeenCalledWith(
      [baseList],
      "list-1",
      persist,
    );

    createTodoListDeleteHandler({
      lists: [baseList],
      persist,
      buildDeleteMessage,
    })(baseList);

    expect(deleteTodoListAndPersist).toHaveBeenCalledWith({
      lists: [baseList],
      list: baseList,
      message: "delete?",
      persist,
    });
  });
};

export const checkListPersistence = ({
  createManagedTodoListsPersistAction,
}: Pick<
  typeof import("../todoListManagementPageActions"),
  "createManagedTodoListsPersistAction"
>) => {
  const baseList = createList();
  it("永続化 action が state と storage 保存を委譲する", () => {
    const setLists = jest.fn();
    const nextLists = [baseList];

    createManagedTodoListsPersistAction({ setLists })(nextLists);

    expect(persistManagedTodoLists).toHaveBeenCalledWith({
      nextLists,
      setLists,
      saveLists: saveTodoListsToLocal,
    });
  });
};
