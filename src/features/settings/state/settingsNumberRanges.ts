export type NumberRange = { min: number; max: number };

/** 設定画面の表示と保存の両方が使う、数値項目の範囲 */
export const SETTINGS_NUMBER_RANGES = {
  defaultDurationMinutes: { min: 1, max: 1440 },
  defaultNotificationMinutes: { min: 0, max: 120 },
  pomodoroFocusMinutes: { min: 1, max: 90 },
  pomodoroBreakMinutes: { min: 1, max: 30 },
  backgroundRefreshIntervalMinutes: { min: 0, max: 60 },
} as const satisfies Record<string, NumberRange>;
