import { useEffect, useRef } from "react";
import type { JournalEntry } from "@/types/routine";
import { CardPanel } from "@/components";
import { formatJournalDate } from "../utils/journalDate";
import journalTexts from "../locales/ja.json";
import { resolveJournalDateFieldValue } from "../journalFormDate";

import {
  JournalEntryFields,
  type JournalFieldInputs,
} from "./JournalEntryFields";

type JournalEditCardProps = JournalFieldInputs & {
  editingEntry: JournalEntry;
  dateInput: string | null;
  onUpdate: () => void;
  onCancel: () => void;
};

export const JournalEditCard = ({
  editingEntry,
  dateInput,
  today,
  titleInput,
  contentInput,
  onTitleChange,
  onContentChange,
  onDateChange,
  onUpdate,
  onCancel,
}: JournalEditCardProps) => {
  const ref = useRef<HTMLDivElement>(null);
  // 一覧やカレンダーから編集を始めると、このカードは画面外になりやすい
  useEffect(() => {
    ref.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [editingEntry]);

  return (
    <CardPanel>
      <div
        ref={ref}
        className="scroll-mt-20 mb-6 p-4 bg-amber-50 dark:bg-amber-100 rounded-lg"
      >
        {/* 見出しは編集前の日付のまま（日付欄を変えても変えない） */}
        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-900 mb-4">
          {formatJournalDate(editingEntry.date)}
          {journalTexts.editCard.editingLabel}
        </h2>

        <div className="space-y-4">
          <JournalEntryFields
            card="editCard"
            dateValue={resolveJournalDateFieldValue(
              dateInput,
              editingEntry,
              today,
            )}
            today={today}
            titleInput={titleInput}
            contentInput={contentInput}
            onTitleChange={onTitleChange}
            onContentChange={onContentChange}
            onDateChange={onDateChange}
          />

          <div className="flex gap-3">
            <button
              onClick={onUpdate}
              className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors font-medium"
            >
              {journalTexts.editCard.updateLabel}
            </button>
            <button
              onClick={onCancel}
              className="px-4 py-2 bg-gray-300 dark:bg-gray-400 text-gray-700 dark:text-gray-900 rounded-lg hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors font-medium"
            >
              {journalTexts.editCard.cancelLabel}
            </button>
          </div>
        </div>
      </div>
    </CardPanel>
  );
};
