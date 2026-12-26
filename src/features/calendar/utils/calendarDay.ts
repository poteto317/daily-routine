import { buildDateString } from "@/lib/calendarMonth";
import { isHoliday } from "@/lib/holidays";
import type { MonthlyHistory, PomodoroHistory } from "@/types/routine";

export type CalendarMonthData = {
  year: number;
  month: number;
  monthHistory: MonthlyHistory;
  pomodoroHistory: PomodoroHistory;
};

export const getCalendarDay = (
  { year, month, monthHistory, pomodoroHistory }: CalendarMonthData,
  day: number,
  todayStr: string,
) => {
  const dateStr = buildDateString(year, month, day);
  const history = monthHistory[dateStr];
  const date = new Date(year, month - 1, day);
  const weekday = date.getDay();
  return {
    dateStr,
    isToday: dateStr === todayStr,
    // 暦日は端末の時刻帯で変換せず、JST の今日と固定長キーで比較する。
    isFuture: dateStr > todayStr,
    isHolidayOrWeekend: isHoliday(date) || weekday === 0 || weekday === 6,
    completionCount: history?.completedRoutineIds.length || 0,
    totalCount: history?.routineSnapshots.length || 0,
    pomodoroCount: pomodoroHistory[dateStr]?.completedPomodoros || 0,
  };
};
