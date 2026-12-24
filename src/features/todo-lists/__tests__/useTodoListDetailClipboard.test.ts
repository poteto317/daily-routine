import { createSelectableItem } from "./todoFixtures";
import { renderHook, act } from "@testing-library/react";
import { useTodoListDetailClipboard } from "../useTodoListDetailClipboard";

describe("useTodoListDetailClipboard", () => {
  it("初期状態では clipboardItems が空配列", () => {
    const { result } = renderHook(() => useTodoListDetailClipboard());

    expect(result.current.clipboardItems).toHaveLength(0);
  });

  it("setClipboard でアイテムが格納される", () => {
    const { result } = renderHook(() => useTodoListDetailClipboard());
    const items = [createSelectableItem("a"), createSelectableItem("b")];

    act(() => {
      result.current.setClipboard(items);
    });

    expect(result.current.clipboardItems).toHaveLength(2);
    expect(result.current.clipboardItems[0].id).toBe("a");
    expect(result.current.clipboardItems[1].id).toBe("b");
  });

  it("clearClipboard を呼ぶと clipboardItems が空になる", () => {
    const { result } = renderHook(() => useTodoListDetailClipboard());

    act(() => {
      result.current.setClipboard([
        createSelectableItem("a"),
        createSelectableItem("b"),
      ]);
    });
    act(() => {
      result.current.clearClipboard();
    });

    expect(result.current.clipboardItems).toHaveLength(0);
  });

  it("setClipboard は既存アイテムを上書きする", () => {
    const { result } = renderHook(() => useTodoListDetailClipboard());

    act(() => {
      result.current.setClipboard([
        createSelectableItem("a"),
        createSelectableItem("b"),
      ]);
    });
    act(() => {
      result.current.setClipboard([createSelectableItem("c")]);
    });

    expect(result.current.clipboardItems).toHaveLength(1);
    expect(result.current.clipboardItems[0].id).toBe("c");
  });

  it("clearClipboard の参照はレンダリング間で安定している", () => {
    const { result, rerender } = renderHook(() => useTodoListDetailClipboard());

    const clearClipboardRef = result.current.clearClipboard;
    rerender();

    expect(result.current.clearClipboard).toBe(clearClipboardRef);
  });

  it("setClipboard の参照はレンダリング間で安定している", () => {
    const { result, rerender } = renderHook(() => useTodoListDetailClipboard());

    const setClipboardRef = result.current.setClipboard;
    rerender();

    expect(result.current.setClipboard).toBe(setClipboardRef);
  });
});
