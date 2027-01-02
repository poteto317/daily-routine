import { act, fireEvent, render, screen } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer, type UndoResult } from "@/lib/undo";
// 公開 API を最小に保つため、バレルには載せず内部モジュールから直接取る
import { offerUndo } from "@/lib/undo/undoOffer";
import { UndoToast } from "../UndoToast";

const offer = (message: string, result: UndoResult = "restored") => {
  const undo = jest.fn(() => result);
  act(() => offerUndo({ message, undo }));
  return undo;
};
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const undoButton = () => screen.queryByRole("button", { name: "元に戻す" });

beforeEach(() => {
  jest.useFakeTimers();
  clearUndoOffer();
  render(<UndoToast />);
});
afterEach(() => {
  act(() => clearUndoOffer());
  jest.useRealTimers();
});

describe("UndoToast", () => {
  it("読み上げの入れ物を先に置き、削除すると文言を出す", () => {
    const region = screen.getByRole("status");
    expect(region).toBeEmptyDOMElement();
    offer("「朝食」を削除しました");
    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent("「朝食」を削除しました");
  });

  it("「元に戻す」で戻して閉じる", () => {
    const undo = offer("a");
    fireEvent.click(undoButton()!);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("「閉じる」で、戻さずに閉じる", () => {
    const undo = offer("a");
    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(undo).not.toHaveBeenCalled();
    expect(getUndoOffer()).toBeNull();
  });

  it("失敗したら残して、もう一度押せる", () => {
    const undo = offer("a").mockReturnValueOnce("failed");
    pass(9_000);
    fireEvent.click(undoButton()!);
    pass(1_000);
    expect(screen.getByRole("status")).toHaveTextContent("元に戻せませんでした");
    fireEvent.click(undoButton()!);
    expect(undo).toHaveBeenCalledTimes(2);
    expect(getUndoOffer()).toBeNull();
  });

  it("後からの変更を残したときは、そのことを知らせて 10 秒後に閉じる", () => {
    offer("a", "superseded");
    act(() => undoButton()!.focus());
    fireEvent.click(undoButton()!);
    expect(screen.getByRole("status")).toHaveTextContent(
      "後から変更されているため、元に戻しませんでした。",
    );
    expect(undoButton()).not.toBeInTheDocument();
    pass(10_000);
    expect(getUndoOffer()).toBeNull();
  });

  it("10 秒で閉じる。続けて削除したら、その時点から数え直す", () => {
    offer("a");
    pass(9_000);
    offer("b");
    pass(9_999);
    expect(screen.getByText("b")).toBeInTheDocument();
    pass(1);
    expect(getUndoOffer()).toBeNull();
  });

  it.each([
    ["ポインターを載せている", fireEvent.pointerEnter, fireEvent.pointerLeave],
    ["中にフォーカスがある", fireEvent.focus, fireEvent.blur],
  ])("%s間は閉じず、離れてから 10 秒で閉じる", (_label, enter, leave) => {
    offer("a");
    const target = undoButton()!.parentElement!;
    enter(target);
    pass(60_000);
    expect(undoButton()).toBeInTheDocument();
    leave(target);
    pass(9_999);
    expect(undoButton()).toBeInTheDocument();
    pass(1);
    expect(getUndoOffer()).toBeNull();
  });
});
