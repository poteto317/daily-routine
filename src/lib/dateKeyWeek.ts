/** YYYY-MM-DD を UTC の0時として計算し、端末のタイムゾーンの影響を避ける。 */
const DAY_MS = 24 * 60 * 60 * 1000;

export const toUtcDate = (dateKey: string): Date =>
  new Date(`${dateKey}T00:00:00.000Z`);

export const addDaysToDateKey = (dateKey: string, days: number): string =>
  new Date(toUtcDate(dateKey).getTime() + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/** dateKey（YYYY-MM-DD）を含む週の月曜 */
export const getMondayKey = (dateKey: string): string => {
  const day = toUtcDate(dateKey).getUTCDay();
  return addDaysToDateKey(dateKey, -((day + 6) % 7));
};
