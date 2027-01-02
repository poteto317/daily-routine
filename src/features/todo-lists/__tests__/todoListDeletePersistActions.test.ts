import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { getTodoLists, saveTodoLists } from "../storage";
import { deleteTodoItemAndPersist } from "../todoListDeletePersistActions";
import { createItem, createList, createTaskList } from "./todoFixtures";

describe("deleteTodoItemAndPersist", () => {
  beforeEach(() => {
    localStorage.clear();
    clearUndoOffer();
  });

  it("確認せずに対象だけを削除して保存し、元に戻すと戻したリストを persist に渡す", () => {
    const other = createList({
      id: "list-2",
      items: [createItem({ id: "item-3" })],
    });
    const lists = [createTaskList(), other];
    saveTodoLists(lists);
    const persist = jest.fn(saveTodoLists);

    const result = deleteTodoItemAndPersist({
      lists,
      listId: "list-1",
      itemId: "item-1",
      message: "削除しました",
      persist,
    });

    expect(result[0].items.map(({ id }) => id)).toEqual(["item-2"]);
    expect(result[1]).toBe(other);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledWith(result);
    expect(getUndoOffer()?.message).toBe("削除しました");

    expect(getUndoOffer()?.undo()).toBe("restored");
    expect(getTodoLists()).toEqual(lists);
    expect(persist).toHaveBeenLastCalledWith(lists);
  });
});
