import { act, fireEvent, render, screen } from "@testing-library/react";
import { getTodayString } from "@/lib/storage/core";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { WeightTrackerPage } from "../WeightTrackerPage";
import { getWeightHistory, saveWeightRecord } from "../storage";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
});
afterEach(() => jest.restoreAllMocks());

it("体重の記録を確認なしで削除し、元に戻すと表示と保存データが戻る", () => {
  const confirm = jest.spyOn(window, "confirm");
  saveWeightRecord("2026-03-10", 70.2, "朝に計測");
  const history = getWeightHistory();
  render(<WeightTrackerPage />);

  fireEvent.click(screen.getByRole("button", { name: "削除" }));

  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByText(/朝に計測/)).not.toBeInTheDocument();
  expect(getWeightHistory()).toEqual({});

  act(() => {
    getUndoOffer()?.undo();
  });

  expect(screen.getByText(/朝に計測/)).toBeInTheDocument();
  expect(getWeightHistory()).toEqual(history);
});

it("開いていたフォームに書いた入力は、別の日の記録を元に戻しても残る", () => {
  saveWeightRecord("2026-03-10", 70.2, "朝に計測");
  render(<WeightTrackerPage />);
  fireEvent.click(screen.getByRole("button", { name: "➕" }));
  const input = screen.getByPlaceholderText("例: 65.5");
  fireEvent.click(screen.getByRole("button", { name: "削除" }));
  fireEvent.change(input, { target: { value: "69" } });

  act(() => {
    getUndoOffer()?.undo();
  });

  expect(input).toHaveValue(69);
  expect(getWeightHistory()["2026-03-10"].weight).toBe(70.2);
});

it("今日の記録を消した後に入力を始めたら、元に戻す提案を取り下げる", () => {
  saveWeightRecord(getTodayString(), 70.2);
  render(<WeightTrackerPage />);
  fireEvent.click(screen.getByRole("button", { name: "削除" }));
  expect(getUndoOffer()).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "➕" }));
  expect(getUndoOffer()).toBeNull();
});
