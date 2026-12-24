import { createReloadedJournalViewState } from "../journalViewStateActions";
import { getJournalHistory, getTodayJournalEntry } from "../storage";

export const checkJournalReload = (
  createLoadJournalDataAction: typeof import("../journalPageReloadActions").createLoadJournalDataAction,
) => {
  const todayEntry = {
    id: "today",
    date: "2024-01-12",
    title: "今日",
    content: "本文",
    createdAt: "2024-01-12T00:00:00.000Z",
    updatedAt: "2024-01-12T00:00:00.000Z",
  };
  const history = { [todayEntry.date]: [todayEntry] };
  const viewState = {
    todayEntry,
    titleInput: "",
    contentInput: "",
    dateInput: null,
    sortedEntries: [todayEntry],
  };
  const setTodayEntry = jest.fn();
  const setTitleInput = jest.fn();
  const setContentInput = jest.fn();
  const setDateInput = jest.fn();
  const setSortedEntries = jest.fn();

  (getTodayJournalEntry as jest.Mock).mockReturnValue(todayEntry);
  (getJournalHistory as jest.Mock).mockReturnValue(history);
  (createReloadedJournalViewState as jest.Mock).mockReturnValue(viewState);

  createLoadJournalDataAction({
    setTodayEntry,
    setTitleInput,
    setContentInput,
    setDateInput,
    setSortedEntries,
  })();

  expect(createReloadedJournalViewState).toHaveBeenCalledWith(
    todayEntry,
    history,
  );
  expect(setTodayEntry).toHaveBeenCalledWith(todayEntry);
  expect(setTitleInput).toHaveBeenCalledWith("");
  expect(setContentInput).toHaveBeenCalledWith("");
  expect(setDateInput).toHaveBeenCalledWith(null);
  expect(setSortedEntries).toHaveBeenCalledWith([todayEntry]);
};
