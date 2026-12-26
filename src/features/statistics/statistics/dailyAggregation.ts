import { calculateDailyStats } from "./daily";
import { calculateRate } from "./helpers";
import type { DailyStats, HistoryMap } from "./types";

interface DailyStatsTotals {
  totalCompleted: number;
  totalRoutines: number;
  averageAchievementRate: number;
}

export const buildDailyStatsForDateKeys = (
  dateKeys: string[],
  historyMap: HistoryMap,
): DailyStats[] => {
  return dateKeys.map((dateKey) =>
    calculateDailyStats(dateKey, historyMap[dateKey] ?? null),
  );
};

export const summarizeDailyStats = (days: DailyStats[]): DailyStatsTotals => {
  const totals = days.reduce(
    (acc, day) => ({
      completed: acc.completed + day.completedCount,
      routines: acc.routines + day.totalCount,
    }),
    { completed: 0, routines: 0 },
  );

  return {
    totalCompleted: totals.completed,
    totalRoutines: totals.routines,
    averageAchievementRate: calculateRate(totals.completed, totals.routines),
  };
};
