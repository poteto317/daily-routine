import { renderHook } from "@testing-library/react";

jest.mock("../todoListDetailViewStateResult", () => ({
  createTodoListDetailViewStateResult: jest.fn(),
}));

jest.mock("../useTodoListDetailComputedState", () => ({
  useTodoListDetailComputedState: jest.fn(),
}));

jest.mock("../useTodoListDetailEditingState", () => ({
  useTodoListDetailEditingState: jest.fn(),
}));

import { useTodoListDetailComputedState } from "../useTodoListDetailComputedState";
import { useTodoListDetailEditingState } from "../useTodoListDetailEditingState";
import { createTodoListDetailViewStateResult } from "../todoListDetailViewStateResult";
import { useTodoListDetailViewState } from "../useTodoListDetailViewState";

describe("useTodoListDetailViewState composition", () => {
  const list = {
    id: "list-1",
    title: "Inbox",
    items: [],
    createdAt: "2026-03-07T00:00:00.000Z",
    updatedAt: "2026-03-07T00:00:00.000Z",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const detailComputed = {
      hideCompleted: false,
      progress: 0,
      visibleItems: [],
      toggleHideCompleted: jest.fn(),
    };
    const detailEditing = {
      editingItemId: null,
      editingListTitle: false,
      startEditItem: jest.fn(),
      startEditListTitle: jest.fn(),
    };
    (useTodoListDetailComputedState as jest.Mock).mockReturnValue(
      detailComputed,
    );
    (useTodoListDetailEditingState as jest.Mock).mockReturnValue(detailEditing);
    (createTodoListDetailViewStateResult as jest.Mock).mockReturnValue({
      ...detailComputed,
      ...detailEditing,
    });
  });

  it("computed/editing hook を compose する", () => {
    const onUpdateItemTitle = jest.fn();
    const onUpdateListTitle = jest.fn();
    const onUpdateListHideCompleted = jest.fn();
    const categories: never[] = [];

    const { result } = renderHook(() =>
      useTodoListDetailViewState({
        list,
        categories,
        onUpdateItemTitle,
        onUpdateListTitle,
        onUpdateListHideCompleted,
      }),
    );

    expect(useTodoListDetailComputedState).toHaveBeenCalledWith({
      list,
      categories,
      onUpdateListHideCompleted,
    });
    expect(useTodoListDetailEditingState).toHaveBeenCalledWith({
      listId: "list-1",
      listTitle: "Inbox",
      onUpdateItemTitle,
      onUpdateListTitle,
    });
    expect(createTodoListDetailViewStateResult).toHaveBeenCalledWith({
      detailComputed: expect.objectContaining({
        hideCompleted: false,
      }),
      detailEditing: expect.objectContaining({
        editingItemId: null,
        editingListTitle: false,
      }),
    });
    expect(result.current).toEqual(
      expect.objectContaining({
        hideCompleted: false,
        editingItemId: null,
        editingListTitle: false,
      }),
    );
  });
});
