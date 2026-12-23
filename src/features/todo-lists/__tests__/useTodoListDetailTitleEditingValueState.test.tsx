import { act, renderHook } from "@testing-library/react";
import { useTodoListDetailTitleEditingValueState } from "../useTodoListDetailTitleEditingValueState";

describe("useTodoListDetailTitleEditingValueState", () => {
  it("title editing value state と input ref を管理する", () => {
    const { result } = renderHook(() =>
      useTodoListDetailTitleEditingValueState(),
    );

    expect(result.current.editingListTitle).toBe(false);
    expect(result.current.readEditingListTitle()).toBe("");
    expect(result.current.listTitleInputRef.current).toBeNull();

    act(() => {
      result.current.setEditingListTitle(true);
      result.current.writeEditingListTitle("Inbox");
    });

    expect(result.current.editingListTitle).toBe(true);
    expect(result.current.readEditingListTitle()).toBe("Inbox");
  });
});
