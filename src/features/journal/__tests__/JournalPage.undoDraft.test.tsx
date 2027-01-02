import { act, fireEvent, render, screen } from "@testing-library/react";
import { clearUndoOffer, getUndoOffer } from "@/lib/undo";
import { JournalPage } from "../JournalPage";
import { getJournalHistory, saveJournalEntry } from "../storage";
import journalTexts from "../locales/ja.json";

const DATE = "2026-03-10";

beforeEach(() => {
  localStorage.clear();
  clearUndoOffer();
  jest.useFakeTimers().setSystemTime(new Date("2026-03-15T12:00:00+09:00"));
});
afterEach(() => jest.useRealTimers());

it("書きかけの入力は、別の記録を消しても、元に戻しても残る", () => {
  saveJournalEntry(DATE, "十日の記録", "本文");
  render(<JournalPage />);
  fireEvent.click(
    screen.getByRole("button", { name: journalTexts.todayCard.addButtonLabel }),
  );
  const content = screen
    .getAllByRole("textbox")
    .find((field) => field.tagName === "TEXTAREA")!;
  fireEvent.change(content, { target: { value: "書きかけ" } });

  fireEvent.click(screen.getByRole("button", { name: "🗑️ 削除" }));
  expect(content).toHaveValue("書きかけ");
  act(() => {
    getUndoOffer()?.undo();
  });

  expect(content).toHaveValue("書きかけ");
  expect(getJournalHistory()[DATE]).toHaveLength(1);
});

it("編集中の記録を消すとフォームも閉じ、元に戻した本文を上書きしない", () => {
  saveJournalEntry(DATE, "十日の記録", "本文");
  const history = getJournalHistory();
  render(<JournalPage />);
  fireEvent.click(screen.getByRole("button", { name: "✏️ 編集" }));
  expect(screen.getByRole("button", { name: "更新" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "🗑️ 削除" }));
  act(() => {
    getUndoOffer()?.undo();
  });

  expect(screen.queryByRole("button", { name: "更新" })).toBeNull();
  expect(getJournalHistory()).toEqual(history);
});
