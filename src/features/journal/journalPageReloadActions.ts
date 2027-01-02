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

type JournalEntrySetters = Pick<
  JournalReloadSetters,
  "setTodayEntry" | "setSortedEntries"
>;

const reloadJournalEntries = ({
  setTodayEntry,
  setSortedEntries,
}: JournalEntrySetters) => {
  const pageData = createReloadedJournalViewState(
    getTodayJournalEntry(),
    getJournalHistory(),
  );
  setTodayEntry(pageData.todayEntry);
  setSortedEntries(pageData.sortedEntries);
  return pageData;
};

/** 記録を読み直し、フォームの入力も空に戻す */
export const createLoadJournalDataAction = (params: JournalReloadSetters) => {
  return () => {
    applyJournalFormInputs(params, reloadJournalEntries(params));
  };
};

/** 記録だけを読み直す。書きかけの入力は残す */
export const createLoadJournalEntriesAction = (params: JournalEntrySetters) => {
  return () => {
    reloadJournalEntries(params);
  };
};
