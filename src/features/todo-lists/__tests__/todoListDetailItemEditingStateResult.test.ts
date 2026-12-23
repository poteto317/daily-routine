import { createTodoListDetailItemEditingStateResult } from "../todoListDetailItemEditingStateResult";

describe("createTodoListDetailItemEditingStateResult", () => {
  it("item editing state の公開 shape を返す", () => {
    const readEditingItemTitle = jest.fn();
    const setEditingItemId = jest.fn();
    const writeEditingItemTitle = jest.fn();
    const startEditItem = jest.fn();

    expect(
      createTodoListDetailItemEditingStateResult({
        editingItemId: "item-1",
        readEditingItemTitle,
        setEditingItemId,
        writeEditingItemTitle,
        startEditItem,
      }),
    ).toEqual({
      editingItemId: "item-1",
      readEditingItemTitle,
      setEditingItemId,
      writeEditingItemTitle,
      startEditItem,
    });
  });
});
