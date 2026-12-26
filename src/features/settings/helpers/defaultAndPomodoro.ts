import texts from "../locales/ja.json";
import { SETTINGS_NUMBER_RANGES } from "../state/settingsNumberRanges";

type NumberFieldViewModel = {
  label: string;
  description: string;
  min: number;
  max: number;
  errorText: string;
  hint: string;
};

const fields = texts.defaultAndPomodoro;

export const DEFAULT_DURATION_FIELD: NumberFieldViewModel = {
  ...fields.defaultDuration,
  ...SETTINGS_NUMBER_RANGES.defaultDurationMinutes,
};
export const DEFAULT_NOTIFICATION_FIELD: NumberFieldViewModel = {
  ...fields.defaultNotification,
  ...SETTINGS_NUMBER_RANGES.defaultNotificationMinutes,
};
export const BACKGROUND_REFRESH_FIELD: NumberFieldViewModel = {
  ...fields.backgroundRefresh,
  ...SETTINGS_NUMBER_RANGES.backgroundRefreshIntervalMinutes,
};

export const POMODORO_FIELDS = {
  focus: {
    ...fields.pomodoroFocus,
    ...SETTINGS_NUMBER_RANGES.pomodoroFocusMinutes,
  },
  break: {
    ...fields.pomodoroBreak,
    ...SETTINGS_NUMBER_RANGES.pomodoroBreakMinutes,
  },
} satisfies Record<"focus" | "break", NumberFieldViewModel>;
