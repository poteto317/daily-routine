const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD の形をしているか。暦の上で実在するかは見ない（2026-02-30 も true） */
export const isDateKeyFormat = (value: string): boolean =>
  DATE_KEY_PATTERN.test(value);

/**
 * "YYYY-MM-DD" の年月日が暦の上で実在するか（例: 2026-02-30 は false）。
 * 形式は見ないので、先に isDateKeyFormat で確かめる。
 * Date.UTC は 0〜99 年を 1900 年代に補正するため、setUTCFullYear で年を直接設定する
 * （firebase-functions の date-utils/dateFormats.ts の isRealDate と同じ）。
 */
export const isRealDate = (value: string): boolean => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
};

/** YYYY-MM-DD の形で、かつ暦の上で実在する日付か。未来や古い日付も true */
export const isDateKey = (value: string): boolean =>
  isDateKeyFormat(value) && isRealDate(value);
