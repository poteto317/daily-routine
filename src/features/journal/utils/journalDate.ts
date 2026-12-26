import { isDateKey, isDateKeyFormat, isRealDate } from "@/lib/dateKey";

/**
 * 保存・更新で受け付ける最も古い日付（YYYY-MM-DD）。日付欄の min にも使う。
 * デスクトップの Chrome は年を 1 文字打つごとに onChange を送る（"202" で 0202 年）ため、
 * 打ちかけの年のまま保存して一覧から消えるのを防ぐ。API（firebase-functions）は対象外
 */
export const JOURNAL_MIN_DATE = "1900-01-01";

/** 日付の検証で保存を拒否する理由。空は invalid-format に含める。too-old は JOURNAL_MIN_DATE より前 */
export type JournalDateError =
  "invalid-format" | "not-real" | "too-old" | "future";

export const getTodayDateString = (): string => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

/**
 * 保存・更新で日付を拒否する理由を返す。問題が無ければ null。
 * today は未来の判定の基準にする今日（YYYY-MM-DD）。
 */
export const getJournalDateError = (
  date: string,
  today: string,
): JournalDateError | null => {
  if (!isDateKeyFormat(date)) return "invalid-format";
  if (!isRealDate(date)) return "not-real";
  // どれも YYYY-MM-DD なので、文字列の比較で日付の前後が分かる
  if (date < JOURNAL_MIN_DATE) return "too-old";
  if (date > today) return "future";
  return null;
};

export const formatJournalDate = (dateStr: string): string => {
  // 日付欄の値が空・不正でも、例外や "Invalid Date" にせず入力をそのまま返す
  if (!isDateKey(dateStr)) return dateStr;

  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
};

export const formatUpdatedAt = (dateTimeStr: string): string => {
  return new Date(dateTimeStr).toLocaleString("ja-JP");
};
