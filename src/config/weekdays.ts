import days from "./locales/days.ja.json";

// Date の曜日番号は日曜が0。祝日（7）はプリセットとルーティンの選択肢にだけ含める。
export const WEEKDAYS = days.slice(0, 7);
export const WEEKDAY_LABELS = WEEKDAYS.map(({ label }) => label);
export const MONDAY_FIRST_WEEKDAYS = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
