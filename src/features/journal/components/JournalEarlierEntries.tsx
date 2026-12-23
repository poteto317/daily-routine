import { useState } from "react";
import { type JournalEntry } from "@/types/routine";
import { JournalCalendar } from "./JournalCalendar";
import { JournalEntryList } from "./JournalEntryList";
import journalTexts from "../locales/ja.json";

type JournalEarlierEntriesProps = {
  /** 今週より前の記録（新しい順） */
  entries: JournalEntry[];
  today: string;
  onDeleteEntry: (entry: JournalEntry) => void;
  onEditEntry: (entry: JournalEntry) => void;
};

export const JournalEarlierEntries = ({
  entries,
  today,
  onDeleteEntry,
  onEditEntry,
}: JournalEarlierEntriesProps) => {
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const selected = entries.filter((entry) => entry.date === selectedDate);
  // 選んだ日の記録が無くなったら選択も解除する（後で同じ日に記録ができても勝手に開かない）
  if (selectedDate !== null && selected.length === 0) setSelectedDate(null);

  const handleChangeMonth = (nextMonth: string) => {
    setMonth(nextMonth);
    setSelectedDate(null);
  };

  return (
    <div className="mt-6 space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-700">
        {journalTexts.pastEntries.calendar.hint}
      </p>
      <JournalCalendar
        month={month}
        currentMonth={currentMonth}
        markedDates={new Set(entries.map((entry) => entry.date))}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        onChangeMonth={handleChangeMonth}
      />
      <JournalEntryList
        entries={selected}
        onDeleteEntry={onDeleteEntry}
        onEditEntry={onEditEntry}
      />
    </div>
  );
};
