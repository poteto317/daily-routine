import texts from "../locales/ja.json";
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
  min: 1,
  max: 1440,
};
export const DEFAULT_NOTIFICATION_FIELD: NumberFieldViewModel = {
  ...fields.defaultNotification,
  min: 0,
  max: 120,
};
export const BACKGROUND_REFRESH_FIELD: NumberFieldViewModel = {
  ...fields.backgroundRefresh,
  min: 0,
  max: 60,
};

export const POMODORO_FIELDS = {
  focus: { ...fields.pomodoroFocus, min: 1, max: 90 },
  break: { ...fields.pomodoroBreak, min: 1, max: 30 },
} satisfies Record<"focus" | "break", NumberFieldViewModel>;
