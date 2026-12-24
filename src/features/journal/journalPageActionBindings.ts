import type { Dispatch, SetStateAction } from "react";
import type { JournalEntry } from "@/types/routine";

type SetValue<T> = Dispatch<SetStateAction<T>>;

export type JournalPageActionBindings = {
  titleInput: string;
  contentInput: string;
  dateInput: string | null;
  editingEntry: JournalEntry | null;
  handleCancelForm: () => void;
  setTodayEntry: SetValue<JournalEntry | null>;
  setTitleInput: SetValue<string>;
  setContentInput: SetValue<string>;
  setDateInput: SetValue<string | null>;
  setSortedEntries: SetValue<JournalEntry[]>;
  setShowForm: SetValue<boolean>;
};

export const createJournalPageActionBindings = ({
  titleInput,
  contentInput,
  dateInput,
  editingEntry,
  handleCancelForm,
  setTodayEntry,
  setTitleInput,
  setContentInput,
  setDateInput,
  setSortedEntries,
  setShowForm,
}: JournalPageActionBindings) => {
  return {
    titleInput,
    contentInput,
    dateInput,
    editingEntry,
    handleCancelForm,
    setTodayEntry,
    setTitleInput,
    setContentInput,
    setDateInput,
    setSortedEntries,
    setShowForm,
  };
};
