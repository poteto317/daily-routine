import { act, renderHook } from "@testing-library/react";
import { useTodoListDetailViewState } from "../useTodoListDetailViewState";

describe("useTodoListDetailViewState", () => {
  const list = {
    id: "list-1",
    title: "Inbox",
    items: [
      {
        id: "item-1",
        title: "Task 1",
        isCompleted: false,
        createdAt: "2026-03-07T00:00:00.000Z",
      },
      {
        id: "item-2",
        title: "Done Task",
        isCompleted: true,
        createdAt: "2026-03-07T00:00:00.000Z",
      },
    ],
    createdAt: "2026-03-07T00:00:00.000Z",
    updatedAt: "2026-03-07T00:00:00.000Z",
  };

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("list.hideCompleted に応じて可視アイテムをフィルタする", () => {
    const { result } = renderHook(() =>
      useTodoListDetailViewState({
        list: { ...list, hideCompleted: true },
        onUpdateItemTitle: jest.fn(),
        onUpdateListTitle: jest.fn(),
        onUpdateListHideCompleted: jest.fn(),
        categories: [],
      }),
    );

    expect(result.current.hideCompleted).toBe(true);
    expect(result.current.visibleItems).toEqual([
      expect.objectContaining({ id: "item-1" }),
    ]);
  });

  it("toggleHideCompleted は onUpdateListHideCompleted をリストIDと反転値付きで呼ぶ", () => {
    const onUpdateListHideCompleted = jest.fn();
    const { result } = renderHook(() =>
      useTodoListDetailViewState({
        list,
        onUpdateItemTitle: jest.fn(),
        onUpdateListTitle: jest.fn(),
        onUpdateListHideCompleted,
        categories: [],
      }),
    );

    expect(result.current.visibleItems).toHaveLength(2);

    act(() => {
      result.current.toggleHideCompleted();
    });

    expect(onUpdateListHideCompleted).toHaveBeenCalledWith("list-1", true);
  });

  it("アイテム編集状態を管理し、確定時に更新を通知する", () => {
    const onUpdateItemTitle = jest.fn();
    const { result } = renderHook(() =>
      useTodoListDetailViewState({
        list,
        onUpdateItemTitle,
        onUpdateListTitle: jest.fn(),
        onUpdateListHideCompleted: jest.fn(),
        categories: [],
      }),
    );

    act(() => {
      result.current.startEditItem("item-1", "Task 1");
    });

    expect(result.current.editingItemId).toBe("item-1");
    expect(result.current.readEditingItemTitle()).toBe("Task 1");

    act(() => {
      result.current.writeEditingItemTitle("Updated Task");
    });

    act(() => {
      result.current.commitEditItem("item-1");
    });

    expect(onUpdateItemTitle).toHaveBeenCalledWith(
      "list-1",
      "item-1",
      "Updated Task",
    );
    expect(result.current.editingItemId).toBeNull();
  });

  it("リスト名編集状態を管理し、確定時に更新を通知する", () => {
    const onUpdateListTitle = jest.fn();
    const { result } = renderHook(() =>
      useTodoListDetailViewState({
        list,
        onUpdateItemTitle: jest.fn(),
        onUpdateListTitle,
        onUpdateListHideCompleted: jest.fn(),
        categories: [],
      }),
    );

    act(() => {
      result.current.startEditListTitle();
      jest.runOnlyPendingTimers();
    });

    expect(result.current.editingListTitle).toBe(true);
    expect(result.current.readEditingListTitle()).toBe("Inbox");

    act(() => {
      result.current.writeEditingListTitle("Work");
    });

    act(() => {
      result.current.commitEditListTitle();
    });

    expect(onUpdateListTitle).toHaveBeenCalledWith("list-1", "Work");
    expect(result.current.editingListTitle).toBe(false);
  });
});
