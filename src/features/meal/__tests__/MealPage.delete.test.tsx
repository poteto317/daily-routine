import { act, fireEvent, render, screen } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { MealPage } from "../MealPage";
import { getMealHistory, saveMealHistory } from "../storage";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
});
afterEach(() => jest.restoreAllMocks());

it("食事の記録を確認なしで削除し、元に戻すと表示と保存データが戻る", () => {
  const confirm = jest.spyOn(window, "confirm");
  const history = {
    "2026-03-10": [
      {
        id: "meal-1",
        date: "2026-03-10",
        mealType: "dinner" as const,
        time: "19:00",
        description: "カレー",
        createdAt: "2026-03-10T10:00:00.000Z",
        updatedAt: "2026-03-10T10:00:00.000Z",
      },
    ],
  };
  saveMealHistory(history);
  render(<MealPage />);

  fireEvent.click(screen.getByRole("button", { name: "🗑️ 削除" }));

  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByText("カレー")).not.toBeInTheDocument();
  expect(getMealHistory()).toEqual({});

  act(() => {
    getUndoOffer()?.undo();
  });

  expect(screen.getByText("カレー")).toBeInTheDocument();
  expect(getMealHistory()).toEqual(history);
});
