import {
  checkCutAndPersist,
  checkEmptyCut,
  checkMissingPasteTarget,
} from "./cutPasteCases";
import { createItem, createNamedList as createList } from "./todoFixtures";
import {
  cutTodoItemsAndPersist,
  pasteTodoItemsAndPersist,
} from "../todoListCutPastePersistActions";

jest.mock("../todoListCutPasteActions", () => ({
  cutTodoItemsFromLists: jest.fn(),
  pasteTodoItemsToLists: jest.fn(),
}));
import {
  cutTodoItemsFromLists,
  pasteTodoItemsToLists,
} from "../todoListCutPasteActions";

beforeEach(() => {
  jest.clearAllMocks();
});

describe("cutTodoItemsAndPersist", () => {
  it(
    "切り取りして persist を呼び、切り取ったアイテムを返す",
    checkCutAndPersist,
  );

  it("切り取ったアイテムを返す（persist の戻り値でなく cutItems）", () => {
    const lists = [createList()];
    const persist = jest.fn();
    const cutItems = [createItem({ id: "a" }), createItem({ id: "b" })];
    const updatedLists = [createList()];
    (cutTodoItemsFromLists as jest.Mock).mockReturnValue({
      updatedLists,
      cutItems,
    });

    const result = cutTodoItemsAndPersist({
      lists,
      listId: "list-1",
      itemIds: new Set(["a", "b"]),
      persist,
    });

    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("a");
    expect(result[1].id).toBe("b");
  });

  it("cutItems が空なら persist を呼ばない", checkEmptyCut);
});

describe("pasteTodoItemsAndPersist", () => {
  it("ペーストして persist を呼ぶ", () => {
    const lists = [createList()];
    const persist = jest.fn();
    const items = [createItem({ id: "a" })];
    const nextLists = [createList({ items })];
    (pasteTodoItemsToLists as jest.Mock).mockReturnValue(nextLists);

    pasteTodoItemsAndPersist({
      lists,
      listId: "list-1",
      items,
      persist,
    });

    expect(persist).toHaveBeenCalledWith(nextLists);
  });

  it("pasteTodoItemsToLists の結果を persist に渡す", () => {
    const lists = [createList()];
    const persist = jest.fn();
    const items = [createItem({ id: "a" }), createItem({ id: "b" })];
    const nextLists = [createList({ items })];
    (pasteTodoItemsToLists as jest.Mock).mockReturnValue(nextLists);

    pasteTodoItemsAndPersist({
      lists,
      listId: "list-1",
      items,
      persist,
    });

    expect(pasteTodoItemsToLists).toHaveBeenCalledWith({
      lists,
      listId: "list-1",
      items,
    });
    expect(persist).toHaveBeenCalledWith(nextLists);
  });

  it("items が空なら persist も pasteTodoItemsToLists も呼ばない", () => {
    const lists = [createList()];
    const persist = jest.fn();

    pasteTodoItemsAndPersist({
      lists,
      listId: "list-1",
      items: [],
      persist,
    });

    expect(pasteTodoItemsToLists).not.toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
  });

  it(
    "対象 listId が存在しないなら persist も pasteTodoItemsToLists も呼ばない",
    checkMissingPasteTarget,
  );
});
