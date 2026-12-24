import { EntryFormActions } from "@/components/EntryFormActions";
import { type JournalEntry } from "@/types/routine";
import journalTexts from "../locales/ja.json";
import {
  getJournalFormOpenButtonLabel,
  getJournalTodayCardHeading,
} from "../helpers";
import {
  getJournalTodayCardHeadingDate,
  resolveJournalDateFieldValue,
} from "../journalFormDate";

import {
  JournalEntryFields,
  type JournalFieldInputs,
} from "./JournalEntryFields";

type JournalTodayCardProps = JournalFieldInputs & {
  dateInput: string | null;
  editingEntry: JournalEntry | null;
  showForm: boolean;
  todayEntry: JournalEntry | null;
  onCancel: () => void;
  onEditEntry: (entry: JournalEntry) => void;
  onOpenForm: () => void;
  onSave: () => void;
  onUpdate: () => void;
};

export const JournalTodayCard = ({
  dateInput,
  editingEntry,
  showForm,
  today,
  todayEntry,
  onCancel,
  onEditEntry,
  onOpenForm,
  onSave,
  onUpdate,
  ...fields
}: JournalTodayCardProps) => {
  const isEditing = editingEntry !== null;
  const dateValue = resolveJournalDateFieldValue(
    dateInput,
    editingEntry,
    today,
  );
  const headingDate = getJournalTodayCardHeadingDate({
    showForm,
    editingEntry,
    dateValue,
    today,
  });

  return (
    <div className="mb-6 p-4 bg-purple-50 dark:bg-purple-100 rounded-lg">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-900">
          {getJournalTodayCardHeading(headingDate, today)}
        </h2>
        {!showForm && (
          <button
            onClick={onOpenForm}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors text-sm font-medium"
          >
            {getJournalFormOpenButtonLabel()}
          </button>
        )}
      </div>

      {showForm ? (
        <div className="space-y-4 mt-4">
          <JournalEntryFields
            {...fields}
            card="todayCard"
            dateValue={dateValue}
            today={today}
          />

          <EntryFormActions
            tone="purple"
            onSubmit={isEditing ? onUpdate : onSave}
            submitLabel={
              isEditing
                ? journalTexts.todayCard.updateLabel
                : journalTexts.todayCard.saveLabel
            }
            cancelLabel={journalTexts.todayCard.cancelLabel}
            onCancel={onCancel}
          />
        </div>
      ) : todayEntry ? (
        <div className="mt-4">
          <div className="flex items-start justify-between">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-900 mb-2">
              {todayEntry.title}
            </h3>
            <button
              onClick={() => onEditEntry(todayEntry)}
              className="text-purple-600 hover:text-purple-700 dark:text-purple-700 dark:hover:text-purple-800 text-sm font-medium ml-2"
            >
              {journalTexts.todayCard.editButtonLabel}
            </button>
          </div>
          <p className="text-gray-700 dark:text-gray-800 whitespace-pre-wrap">
            {todayEntry.content}
          </p>
        </div>
      ) : (
        <p className="text-gray-500 dark:text-gray-600 text-sm mt-2">
          {journalTexts.todayCard.emptyLabel}
        </p>
      )}
    </div>
  );
};
