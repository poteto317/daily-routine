import { useCallback } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { JournalEntry } from "@/types/routine";
import { createJournalPageReloadActionResult } from "./journalPageReloadActionResult";
import {
  createLoadJournalDataAction,
  createLoadJournalEntriesAction,
} from "./journalPageReloadActions";

type SetValue<T> = Dispatch<SetStateAction<T>>;

type UseJournalPageReloadActionParams = {
  setTodayEntry: SetValue<JournalEntry | null>;
  setTitleInput: SetValue<string>;
  setContentInput: SetValue<string>;
  setDateInput: SetValue<string | null>;
  setSortedEntries: SetValue<JournalEntry[]>;
};

export const useJournalPageReloadAction = ({
  setTodayEntry,
  setTitleInput,
  setContentInput,
  setDateInput,
  setSortedEntries,
}: UseJournalPageReloadActionParams) => {
  const loadData = useCallback(() => {
    createLoadJournalDataAction({
      setTodayEntry,
      setTitleInput,
      setContentInput,
      setDateInput,
      setSortedEntries,
    })();
  }, [
    setContentInput,
    setDateInput,
    setSortedEntries,
    setTitleInput,
    setTodayEntry,
  ]);

  const loadEntries = useCallback(() => {
    createLoadJournalEntriesAction({ setTodayEntry, setSortedEntries })();
  }, [setSortedEntries, setTodayEntry]);

  return createJournalPageReloadActionResult({ loadData, loadEntries });
};
