import { pickFields } from "@/lib/pickFields";
import type { JournalEntry } from "@/types/routine";

type CreateJournalPageActionsResultParams = {
  handleDeleteEntry: (entry: JournalEntry) => void;
  handleSaveEntry: () => void;
  handleUpdateEntry: () => void;
  loadData: () => void;
};

export const createJournalPageActionsResult = (
  args: CreateJournalPageActionsResultParams,
) =>
  pickFields(
    args,
    "handleDeleteEntry",
    "handleSaveEntry",
    "handleUpdateEntry",
    "loadData",
  );
