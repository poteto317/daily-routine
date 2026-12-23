import { type JournalEntry } from "@/types/routine";
import { CardPanel } from "@/components";
import { splitJournalEntriesByWeek } from "../journalCalendar";
import { JournalEarlierEntries } from "./JournalEarlierEntries";
import { JournalEntryList } from "./JournalEntryList";
import journalTexts from "../locales/ja.json";

type JournalPastEntriesProps = {
  /** すべての記録（新しい順） */
  entries: JournalEntry[];
  today: string;
  onDeleteEntry: (entry: JournalEntry) => void;
  onEditEntry: (entry: JournalEntry) => void;
};

export const JournalPastEntries = ({
  entries,
  today,
  onDeleteEntry,
  onEditEntry,
}: JournalPastEntriesProps) => {
  const { thisWeek, earlier } = splitJournalEntriesByWeek(entries, today);
  const actions = { onDeleteEntry, onEditEntry };

  return (
    <CardPanel className="mb-0!">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-900 mb-4">
        {journalTexts.pastEntries.title}
      </h2>

      {thisWeek.length === 0 ? (
        <p className="text-gray-500 dark:text-gray-600 text-center py-8">
          {journalTexts.pastEntries.empty}
        </p>
      ) : (
        <JournalEntryList entries={thisWeek} {...actions} />
      )}

      <JournalEarlierEntries entries={earlier} today={today} {...actions} />
    </CardPanel>
  );
};
