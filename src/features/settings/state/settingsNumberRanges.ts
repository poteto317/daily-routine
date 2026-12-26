export type NumberRange = { min: number; max: number };

/** 数値項目の範囲。設定画面の表示と保存、自動更新の間隔の上限が使う */
export const SETTINGS_NUMBER_RANGES = {
  defaultDurationMinutes: { min: 1, max: 1440 },
  defaultNotificationMinutes: { min: 0, max: 120 },
  pomodoroFocusMinutes: { min: 1, max: 90 },
  pomodoroBreakMinutes: { min: 1, max: 30 },
  backgroundRefreshIntervalMinutes: { min: 0, max: 60 },
} as const satisfies Record<string, NumberRange>;
