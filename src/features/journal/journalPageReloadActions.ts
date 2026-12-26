import type { Dispatch, SetStateAction } from "react";
import type { JournalEntry } from "@/types/routine";
import {
  applyJournalFormInputs,
  type JournalFormInputSetters,
} from "./journalFormInputs";
import { getJournalHistory, getTodayJournalEntry } from "./storage";
import { createReloadedJournalViewState } from "./journalViewStateActions";

type SetValue<T> = Dispatch<SetStateAction<T>>;

type JournalReloadSetters = JournalFormInputSetters & {
  setTodayEntry: SetValue<JournalEntry | null>;
  setSortedEntries: SetValue<JournalEntry[]>;
};

export const createLoadJournalDataAction = (params: JournalReloadSetters) => {
  const { setTodayEntry, setSortedEntries } = params;

  return () => {
    const pageData = createReloadedJournalViewState(
      getTodayJournalEntry(),
      getJournalHistory(),
    );
    setTodayEntry(pageData.todayEntry);
    applyJournalFormInputs(params, pageData);
    setSortedEntries(pageData.sortedEntries);
  };
};
