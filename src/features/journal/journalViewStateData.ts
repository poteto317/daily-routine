import { pickFields } from "@/lib/pickFields";
import type { JournalEntry, JournalHistory } from "@/types/routine";
import { createJournalPageData } from "./journalPageDataActions";

type JournalData = ReturnType<typeof createJournalPageData>;
export type JournalViewState = JournalData & { showForm: boolean };

export const createReloadedJournalViewState = (
  todayEntry: JournalEntry | null,
  history: JournalHistory,
): JournalData =>
  pickFields(
    createJournalPageData(todayEntry, history),
    "todayEntry",
    "titleInput",
    "contentInput",
    "dateInput",
    "sortedEntries",
  );

export const createInitialJournalViewState = (
  todayEntry: JournalEntry | null,
  history: JournalHistory,
): JournalViewState => ({
  ...createReloadedJournalViewState(todayEntry, history),
  showForm: false,
});
