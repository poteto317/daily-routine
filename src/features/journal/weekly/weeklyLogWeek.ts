import { addDaysToDateKey as addDays } from "@/lib/dateKeyWeek";

export { addDays };
export {
  getMondayKey as getWeeklyLogWeekStart,
  toUtcDate,
} from "@/lib/dateKeyWeek";

/** 週の開始日を weeks 週ずらす（負なら前の週） */
export const shiftWeeklyLogWeek = (weekStart: string, weeks: number): string =>
  addDays(weekStart, weeks * 7);
