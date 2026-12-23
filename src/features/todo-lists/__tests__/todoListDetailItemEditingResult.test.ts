import { createTodoListDetailItemEditingResult } from "../todoListDetailItemEditingResult";

describe("createTodoListDetailItemEditingResult", () => {
  it("item editing state と actions の公開 shape をまとめて返す", () => {
    const itemEditingState = {
      editingItemId: "item-1",
      readEditingItemTitle: jest.fn(() => "Task 1"),
      setEditingItemId: jest.fn(),
      writeEditingItemTitle: jest.fn(),
      startEditItem: jest.fn(),
    };
    const itemEditingActions = {
      cancelEditItem: jest.fn(),
      commitEditItem: jest.fn(),
    };

    const result = createTodoListDetailItemEditingResult({
      itemEditingState,
      itemEditingActions,
    });

    expect(result).toEqual({
      ...itemEditingState,
      ...itemEditingActions,
    });
  });
});
