import { MONDAY_FIRST_WEEKDAYS } from "@/config/weekdays";
import { PeriodNavButton } from "@/components";
import { buildJournalMonthCells, shiftJournalMonth } from "../journalCalendar";
import { formatJournalDate } from "../utils/journalDate";
import journalTexts from "../locales/ja.json";

type JournalCalendarProps = {
  /** 表示する月（YYYY-MM） */
  month: string;
  /** これより先の月へは移れない */
  currentMonth: string;
  /** 印を付けて押せるようにする日 */
  markedDates: ReadonlySet<string>;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  onChangeMonth: (month: string) => void;
};

const { calendar: texts } = journalTexts.pastEntries;

export const JournalCalendar = ({
  month,
  currentMonth,
  markedDates,
  selectedDate,
  onSelectDate,
  onChangeMonth,
}: JournalCalendarProps) => {
  const [year, monthNumber] = month.split("-").map(Number);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <PeriodNavButton
          type="button"
          direction="previous"
          ariaLabel={texts.previousMonth}
          onClick={() => onChangeMonth(shiftJournalMonth(month, -1))}
        />
        <span
          aria-live="polite"
          className="font-semibold text-gray-900 dark:text-gray-900"
        >
          {texts.monthTemplate
            .replace("{year}", String(year))
            .replace("{month}", String(monthNumber))}
        </span>
        {month < currentMonth ? (
          <PeriodNavButton
            type="button"
            direction="next"
            ariaLabel={texts.nextMonth}
            onClick={() => onChangeMonth(shiftJournalMonth(month, 1))}
          />
        ) : (
          <span className="w-9" />
        )}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {MONDAY_FIRST_WEEKDAYS.map(({ value, label }) => (
          <span key={value} className="text-gray-500 dark:text-gray-600">
            {label}
          </span>
        ))}
        {buildJournalMonthCells(month).map((date, index) =>
          date === null ? (
            <span key={`empty-${index}`} />
          ) : (
            <button
              key={date}
              type="button"
              disabled={!markedDates.has(date)}
              aria-pressed={date === selectedDate}
              aria-label={texts.dayAriaTemplate.replace(
                "{date}",
                formatJournalDate(date),
              )}
              onClick={() => onSelectDate(date)}
              className="h-11 flex flex-col items-center justify-center rounded-lg text-gray-900 dark:text-gray-900 enabled:hover:bg-purple-100 disabled:text-gray-400 dark:disabled:text-gray-400 aria-pressed:bg-purple-200"
            >
              {Number(date.slice(8))}
              {markedDates.has(date) && (
                <span
                  aria-hidden="true"
                  className="text-[10px] text-purple-600"
                >
                  ●
                </span>
              )}
            </button>
          ),
        )}
      </div>
    </div>
  );
};
