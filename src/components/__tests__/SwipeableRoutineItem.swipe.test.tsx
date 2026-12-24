import { act, cleanup, fireEvent } from "@testing-library/react";
import {
  mockOnSwipeAction,
  renderSwipeable,
  triggerSwipe,
} from "./SwipeableRoutineItem.test-utils";

describe("SwipeableRoutineItem swipe", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it.each([99, 100])(
    "左に %i px タッチ移動したとき、100px以上で200ms後に一度だけ実行する",
    (distance) => {
      jest.useFakeTimers();
      const container = renderSwipeable({ isEditMode: true });
      triggerSwipe(container, 300, 300 - distance);
      act(() => jest.advanceTimersByTime(199));
      expect(mockOnSwipeAction).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(mockOnSwipeAction).toHaveBeenCalledTimes(distance >= 100 ? 1 : 0);
      expect(container.lastElementChild).toHaveStyle({
        transform: "translateX(-0px)",
      });
    },
  );

  it("マウスで要素外に移動しても120pxで止まり、マウスを離すと一度だけ実行する", () => {
    jest.useFakeTimers();
    const container = renderSwipeable({ isEditMode: true });
    fireEvent.mouseDown(container, { clientX: 300 });
    fireEvent.mouseMove(window, { clientX: 100 });
    expect(container.lastElementChild).toHaveStyle({
      transform: "translateX(-120px)",
    });
    fireEvent.mouseUp(window);
    fireEvent.mouseUp(window);
    act(() => jest.advanceTimersByTime(200));
    expect(mockOnSwipeAction).toHaveBeenCalledTimes(1);
  });

  it.each(["終了", "破棄"])("ドラッグ%s時はwindowの購読を解除する", (mode) => {
    const add = jest.spyOn(window, "addEventListener");
    const remove = jest.spyOn(window, "removeEventListener");
    const container = renderSwipeable({ isEditMode: true });
    fireEvent.mouseDown(container, { clientX: 300 });
    if (mode === "終了") fireEvent.mouseUp(window);
    else cleanup();
    for (const event of ["mousemove", "mouseup"]) {
      const listener = add.mock.calls.find(([type]) => type === event)?.[1];
      expect(listener).toBeDefined();
      expect(remove).toHaveBeenCalledWith(event, listener);
    }
  });

  it("左へのスワイプのみ許可（右スワイプは無効）", () => {
    const container = renderSwipeable({ isEditMode: true });
    jest.useFakeTimers();
    triggerSwipe(container, 100, 300);
    act(() => jest.advanceTimersByTime(200));
    expect(mockOnSwipeAction).not.toHaveBeenCalled();
  });
});
