import { buildDateString, getDaysInMonth } from "@/lib/calendarMonth";
import {
  buildDailyStatsForDateKeys,
  summarizeDailyStats,
} from "./dailyAggregation";
import type { DailyStats, HistoryMap, MonthlyStats } from "./types";

export const buildMonthlyDailyStats = (
  year: number,
  month: number,
  monthHistory: HistoryMap,
): DailyStats[] => {
  const dateKeys = Array.from(
    { length: getDaysInMonth(year, month) },
    (_, index) => buildDateString(year, month, index + 1),
  );

  return buildDailyStatsForDateKeys(dateKeys, monthHistory);
};

const findMonthlyAchievementExtremes = (
  days: DailyStats[],
): Pick<MonthlyStats, "bestDay" | "worstDay"> => {
  return days.reduce<Pick<MonthlyStats, "bestDay" | "worstDay">>(
    (acc, day) => {
      if (day.totalCount === 0) return acc;

      return {
        bestDay:
          !acc.bestDay || day.achievementRate > acc.bestDay.achievementRate
            ? day
            : acc.bestDay,
        worstDay:
          !acc.worstDay || day.achievementRate < acc.worstDay.achievementRate
            ? day
            : acc.worstDay,
      };
    },
    { bestDay: null, worstDay: null },
  );
};

export const buildMonthlyStats = (
  year: number,
  month: number,
  days: DailyStats[],
): MonthlyStats => {
  const totals = summarizeDailyStats(days);
  const extremes = findMonthlyAchievementExtremes(days);

  return {
    year,
    month,
    days,
    ...totals,
    ...extremes,
  };
};
