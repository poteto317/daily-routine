import { toUtcDate } from "@/lib/dateKeyWeek";

/** YYYY-MM-DD 形式で、暦に実在する日付かを判定する。年 0000 は受け付けない。 */
export function isDay(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.startsWith("0000")
  )
    return false;
  const date = toUtcDate(value);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}
