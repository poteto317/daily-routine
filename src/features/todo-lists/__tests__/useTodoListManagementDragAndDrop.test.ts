import { dragEnd } from "./todoDragEvent";
import { renderHook } from "@testing-library/react";

// センサーの種類と設定値は useSortableListSensors.test.ts が確かめる。
// ここでは共通のセンサーをそのまま返すこと（同一性）だけを確かめる。
const mockSharedSensors = [{ sensor: "shared" }];
jest.mock("@/hooks/useSortableListSensors", () => ({
  useSortableListSensors: () => mockSharedSensors,
}));
import { useTodoListManagementDragAndDrop } from "../useTodoListManagementDragAndDrop";

describe("useTodoListManagementDragAndDrop", () => {
  it("over が null なら onReorderLists を呼ばない", () => {
    const onReorderLists = jest.fn();
    const { result } = renderHook(() =>
      useTodoListManagementDragAndDrop({ onReorderLists }),
    );

    result.current.handleDragEnd(dragEnd("list-a", null));

    expect(onReorderLists).not.toHaveBeenCalled();
  });

  it("active と over が同じなら onReorderLists を呼ばない", () => {
    const onReorderLists = jest.fn();
    const { result } = renderHook(() =>
      useTodoListManagementDragAndDrop({ onReorderLists }),
    );

    result.current.handleDragEnd(dragEnd("list-a", "list-a"));

    expect(onReorderLists).not.toHaveBeenCalled();
  });

  it("active と over が違えば (active の ID, over の ID) の順で呼ぶ", () => {
    const onReorderLists = jest.fn();
    const { result } = renderHook(() =>
      useTodoListManagementDragAndDrop({ onReorderLists }),
    );

    result.current.handleDragEnd(dragEnd("list-c", "list-a"));

    expect(onReorderLists).toHaveBeenCalledTimes(1);
    expect(onReorderLists).toHaveBeenCalledWith("list-c", "list-a");
  });

  it("sensors は共通の useSortableListSensors の戻り値をそのまま返す", () => {
    const { result } = renderHook(() =>
      useTodoListManagementDragAndDrop({ onReorderLists: jest.fn() }),
    );

    expect(result.current.sensors).toBe(mockSharedSensors);
  });
});
