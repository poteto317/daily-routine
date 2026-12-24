import { createItem, createNamedList as createList } from "./todoFixtures";
import {
  createCutTodoItemsHandler,
  createPasteTodoItemsHandler,
} from "../todoListDetailItemHandlers";

jest.mock("../todoListCutPastePersistActions", () => ({
  ...jest.requireActual("../todoListCutPastePersistActions"),
  cutTodoItemsAndPersist: jest.fn(),
  pasteTodoItemsAndPersist: jest.fn(),
}));
import {
  cutTodoItemsAndPersist,
  pasteTodoItemsAndPersist,
} from "../todoListCutPastePersistActions";

describe("createCutTodoItemsHandler", () => {
  it("切り取りハンドラを作成し、persist を呼ぶ", () => {
    const lists = [createList()];
    const persist = jest.fn();
    const cutItems = [createItem({ id: "a" })];
    (cutTodoItemsAndPersist as jest.Mock).mockReturnValue(cutItems);

    const handler = createCutTodoItemsHandler({ lists, persist });
    const result = handler("list-1", new Set(["a"]));

    expect(cutTodoItemsAndPersist).toHaveBeenCalledWith({
      lists,
      listId: "list-1",
      itemIds: new Set(["a"]),
      persist,
    });
    expect(result).toBe(cutItems);
  });

  it("空の itemIds でも cutTodoItemsAndPersist に委譲される（空チェックは todoListCutPastePersistActions に委ねる）", () => {
    const lists = [createList()];
    const persist = jest.fn();
    (cutTodoItemsAndPersist as jest.Mock).mockReturnValue([]);

    const handler = createCutTodoItemsHandler({ lists, persist });
    handler("list-1", new Set());

    expect(cutTodoItemsAndPersist).toHaveBeenCalledWith({
      lists,
      listId: "list-1",
      itemIds: new Set(),
      persist,
    });
  });
});

describe("createPasteTodoItemsHandler", () => {
  it("ペーストハンドラを作成し、persist を呼ぶ", () => {
    const lists = [createList()];
    const persist = jest.fn();
    const items = [createItem({ id: "a" })];

    const handler = createPasteTodoItemsHandler({ lists, persist });
    handler("list-1", items);

    expect(pasteTodoItemsAndPersist).toHaveBeenCalledWith({
      lists,
      listId: "list-1",
      items,
      persist,
    });
  });

  it("空アイテム配列でも呼び出される（空チェックは todoListCutPastePersistActions に委ねる）", () => {
    const lists = [createList()];
    const persist = jest.fn();

    const handler = createPasteTodoItemsHandler({ lists, persist });
    handler("list-1", []);

    expect(pasteTodoItemsAndPersist).toHaveBeenCalledWith({
      lists,
      listId: "list-1",
      items: [],
      persist,
    });
  });
});
