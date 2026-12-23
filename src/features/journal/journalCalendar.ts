import type { JournalEntry } from "@/types/routine";
import { addDays, getWeeklyLogWeekStart } from "./weekly/weeklyLogWeek";

/** 今週（月曜以降）の記録と、それより前の記録に分ける */
export const splitJournalEntriesByWeek = (
  entries: JournalEntry[],
  today: string,
): { thisWeek: JournalEntry[]; earlier: JournalEntry[] } => {
  const weekStart = getWeeklyLogWeekStart(today);

  return {
    thisWeek: entries.filter((entry) => entry.date >= weekStart),
    earlier: entries.filter((entry) => entry.date < weekStart),
  };
};

/** month（YYYY-MM）を delta か月ずらす */
export const shiftJournalMonth = (month: string, delta: number): string => {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + delta, 1))
    .toISOString()
    .slice(0, 7);
};

/** 月曜始まりのカレンダーのマス。月の初日より前は null */
export const buildJournalMonthCells = (month: string): (string | null)[] => {
  const firstDay = `${month}-01`;
  const weekStart = getWeeklyLogWeekStart(firstDay);
  const nextMonth = `${shiftJournalMonth(month, 1)}-01`;
  const cells: (string | null)[] = [];

  for (let date = weekStart; date < nextMonth; date = addDays(date, 1)) {
    cells.push(date < firstDay ? null : date);
  }

  return cells;
};
