import { isDateKey } from "./dateKey";

/** YYYY-MM-DD 形式で、暦に実在する日付かを判定する。年 0000 は受け付けない。 */
export function isDay(value: unknown): value is string {
  return (
    typeof value === "string" && !value.startsWith("0000") && isDateKey(value)
  );
}
