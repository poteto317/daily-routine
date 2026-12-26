import { useJstTodayKey } from "@/hooks/useToday";
import { getDaysInMonth } from "@/lib/calendarMonth";
import { getCalendarDay, type CalendarMonthData } from "../utils/calendarDay";
import { getFirstDayOfMonth } from "../utils/calendarDate";
import {
  getCalendarDayButtonClassName,
  getCalendarDayTextClassName,
  getCompletionDotClassName,
} from "../helpers";

type CalendarGridProps = CalendarMonthData & {
  selectedDate: string | null;
  onDateClick: (dateStr: string) => void;
};

export const CalendarGrid = (props: CalendarGridProps) => {
  const { month, year, selectedDate, onDateClick } = props;
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const todayStr = useJstTodayKey();

  const cells: React.ReactElement[] = [];

  for (let index = 0; index < firstDay; index++) {
    cells.push(
      <div key={`empty-${index}`} className="aspect-square p-1"></div>,
    );
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const {
      dateStr,
      completionCount,
      totalCount,
      pomodoroCount,
      isToday,
      isFuture,
      isHolidayOrWeekend,
    } = getCalendarDay(props, day, todayStr);

    cells.push(
      <button
        key={dateStr}
        onClick={() => !isFuture && onDateClick(dateStr)}
        disabled={isFuture}
        className={getCalendarDayButtonClassName({
          isFuture,
          isSelected: selectedDate === dateStr,
          isToday,
        })}
      >
        <div className="flex flex-col items-center justify-center h-full">
          <span
            className={getCalendarDayTextClassName({
              isHolidayOrWeekend,
              isToday,
            })}
          >
            {day}
          </span>
          {completionCount > 0 && (
            <div className="flex items-center gap-0.5 mt-1">
              <div
                className={getCompletionDotClassName(
                  completionCount,
                  totalCount,
                )}
              ></div>
              <span className="text-[10px] text-gray-500 dark:text-gray-600">
                {completionCount}/{totalCount}
              </span>
            </div>
          )}
          {pomodoroCount > 0 && (
            <div className="flex items-center gap-0.5">
              <span className="text-[10px]">🍅</span>
              <span className="text-[10px] text-purple-600 dark:text-purple-700 font-semibold">
                {pomodoroCount}
              </span>
            </div>
          )}
        </div>
      </button>,
    );
  }

  return <div className="grid grid-cols-7 gap-1 mb-4">{cells}</div>;
};
