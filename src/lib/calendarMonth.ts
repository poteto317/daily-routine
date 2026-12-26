/** 月（1 始まり）の日数 */
export const getDaysInMonth = (year: number, month: number): number =>
  new Date(year, month, 0).getDate();

/** 年・月（1 始まり）・日から YYYY-MM-DD を組み立てる */
export const buildDateString = (
  year: number,
  month: number,
  day: number,
): string =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
