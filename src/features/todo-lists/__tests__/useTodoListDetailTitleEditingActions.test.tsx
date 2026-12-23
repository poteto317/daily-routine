import { act, renderHook } from "@testing-library/react";
import { useTodoListDetailTitleEditingActions } from "../useTodoListDetailTitleEditingActions";

describe("useTodoListDetailTitleEditingActions", () => {
  it("start/commit/cancel handler を組み立てる", () => {
    const onUpdateListTitle = jest.fn();
    const setEditingListTitle = jest.fn();
    const writeEditingListTitle = jest.fn();

    let title = "";

    const { result } = renderHook(() =>
      useTodoListDetailTitleEditingActions({
        listId: "list-1",
        listTitle: "Inbox",
        readEditingListTitle: () => title,
        onUpdateListTitle,
        setEditingListTitle,
        writeEditingListTitle,
      }),
    );

    act(() => {
      result.current.startEditListTitle();
    });

    expect(writeEditingListTitle).toHaveBeenCalledWith("Inbox");
    expect(setEditingListTitle).toHaveBeenCalledWith(true);

    title = "Work";

    act(() => {
      result.current.commitEditListTitle();
    });

    expect(onUpdateListTitle).toHaveBeenCalledWith("list-1", "Work");
    expect(setEditingListTitle).toHaveBeenCalledWith(false);

    act(() => {
      result.current.cancelEditListTitle();
    });

    expect(setEditingListTitle).toHaveBeenLastCalledWith(false);
  });
});
