import { EntryFormActions } from "@/components/EntryFormActions";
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
  onUpdate,
  onCancel,
  ...fields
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
            {...fields}
            card="editCard"
            dateValue={resolveJournalDateFieldValue(
              dateInput,
              editingEntry,
              today,
            )}
            today={today}
          />

          <EntryFormActions
            tone="amber"
            onSubmit={onUpdate}
            submitLabel={journalTexts.editCard.updateLabel}
            cancelLabel={journalTexts.editCard.cancelLabel}
            onCancel={onCancel}
          />
        </div>
      </div>
    </CardPanel>
  );
};
