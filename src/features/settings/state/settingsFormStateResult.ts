import type { createSettingsInputStateResult } from "./settingsInputStateResult";
import type { Dispatch, SetStateAction } from "react";
import type { AppSettings } from "@/types/routine";

export type SettingsFormState = ReturnType<
  typeof createSettingsInputStateResult
> & {
  settings: AppSettings;
  setSettings: Dispatch<SetStateAction<AppSettings>>;
  handleThemeChange: (nextTheme: AppSettings["theme"]) => void;
};

export const createSettingsFormStateResult = ({
  settings,
  setSettings,
  durationInput,
  setDurationInput,
  notificationInput,
  setNotificationInput,
  pomodoroFocusInput,
  setPomodoroFocusInput,
  pomodoroBreakInput,
  setPomodoroBreakInput,
  backgroundRefreshIntervalInput,
  setBackgroundRefreshIntervalInput,
  handleThemeChange,
}: SettingsFormState) => ({
  settings,
  setSettings,
  durationInput,
  setDurationInput,
  notificationInput,
  setNotificationInput,
  pomodoroFocusInput,
  setPomodoroFocusInput,
  pomodoroBreakInput,
  setPomodoroBreakInput,
  backgroundRefreshIntervalInput,
  setBackgroundRefreshIntervalInput,
  handleThemeChange,
});
