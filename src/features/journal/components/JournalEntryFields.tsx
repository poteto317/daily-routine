import journalTexts from "../locales/ja.json";
import { JOURNAL_MIN_DATE } from "../utils/journalDate";

export type JournalFieldInputs = {
  today: string;
  titleInput: string;
  contentInput: string;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onDateChange: (value: string) => void;
};

type Props = JournalFieldInputs & {
  card: "todayCard" | "editCard";
  dateValue: string;
};

const labelClass =
  "block text-sm font-medium text-gray-700 dark:text-gray-800 mb-1";

export const JournalEntryFields = ({
  card,
  dateValue,
  today,
  titleInput,
  contentInput,
  onTitleChange,
  onContentChange,
  onDateChange,
}: Props) => {
  const texts = journalTexts[card];
  const prefix = card === "editCard" ? "edit-journal" : "journal";
  const focusClass =
    card === "editCard" ? "focus:ring-amber-500" : "focus:ring-purple-500";
  const fieldClass = `w-full px-3 py-2 border border-gray-300 dark:border-gray-400 rounded-lg focus:ring-2 ${focusClass} dark:bg-white dark:text-gray-900`;
  return (
    <>
      <div>
        <label htmlFor={`${prefix}-date`} className={labelClass}>
          {texts.dateInputLabel}
        </label>
        <input
          id={`${prefix}-date`}
          type="date"
          value={dateValue}
          min={JOURNAL_MIN_DATE}
          max={today}
          onChange={(e) => onDateChange(e.target.value)}
          className={fieldClass}
        />
      </div>

      <div>
        <label htmlFor={`${prefix}-title`} className={labelClass}>
          {texts.titleInputLabel}
        </label>
        <input
          id={`${prefix}-title`}
          type="text"
          value={titleInput}
          onChange={(e) => onTitleChange(e.target.value)}
          className={fieldClass}
          placeholder={texts.titlePlaceholder}
        />
      </div>

      <div>
        <label htmlFor={`${prefix}-content`} className={labelClass}>
          {texts.contentInputLabel}
        </label>
        <textarea
          id={`${prefix}-content`}
          value={contentInput}
          onChange={(e) => onContentChange(e.target.value)}
          rows={8}
          className={fieldClass}
          placeholder={texts.contentPlaceholder}
        />
      </div>
    </>
  );
};
