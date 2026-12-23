import type { JournalEntry, JournalHistory } from "@/types/routine";

export const getSortedJournalEntries = (
  history: JournalHistory,
): JournalEntry[] => {
  return Object.values(history)
    .flat()
    .sort((left, right) => {
      return (
        right.date.localeCompare(left.date) ||
        right.updatedAt.localeCompare(left.updatedAt)
      );
    });
};
