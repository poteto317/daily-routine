/** 日付キー（YYYY-MM-DD）を「2026年3月15日(日)」の形にする */
export const formatDateWithWeekday = (dateKey: string): string =>
  new Date(`${dateKey}T00:00:00`).toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
