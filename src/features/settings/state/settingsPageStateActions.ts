import type { AppSettings } from "@/types/routine";
import type { VisibleFeaturesState } from "./featureVisibility";
import type { MonitoredLine } from "./constants";
import {
  SETTINGS_NUMBER_RANGES,
  type NumberRange,
} from "./settingsNumberRanges";

type ParsedSettingsNumbers = {
  defaultDurationMinutes: number;
  defaultNotificationMinutes: number;
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  backgroundRefreshIntervalMinutes: number;
};

type BuildUpdatedSettingsArgs = {
  settings: AppSettings;
  durationInput: string;
  notificationInput: string;
  pomodoroFocusInput: string;
  pomodoroBreakInput: string;
  backgroundRefreshIntervalInput: string;
  trainDelayEnabled: boolean;
  monitoredLines: MonitoredLine[];
  visibleFeatures: VisibleFeaturesState;
  menuOrder?: string[];
};

type PersistUpdatedSettingsArgs = {
  updatedSettings: AppSettings | null;
  saveSettings: (settings: AppSettings) => void;
  applyTheme: (theme: AppSettings["theme"]) => void;
};

const parseSettingNumber = (
  value: string,
  { min, max }: NumberRange,
): number | null => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    return null;
  }
  return parsed;
};

const parseSettingsNumbers = (
  durationInput: string,
  notificationInput: string,
  pomodoroFocusInput: string,
  pomodoroBreakInput: string,
  backgroundRefreshIntervalInput: string,
): ParsedSettingsNumbers | null => {
  const defaultDurationMinutes = parseSettingNumber(
    durationInput,
    SETTINGS_NUMBER_RANGES.defaultDurationMinutes,
  );
  const defaultNotificationMinutes = parseSettingNumber(
    notificationInput,
    SETTINGS_NUMBER_RANGES.defaultNotificationMinutes,
  );
  const pomodoroFocusMinutes = parseSettingNumber(
    pomodoroFocusInput,
    SETTINGS_NUMBER_RANGES.pomodoroFocusMinutes,
  );
  const pomodoroBreakMinutes = parseSettingNumber(
    pomodoroBreakInput,
    SETTINGS_NUMBER_RANGES.pomodoroBreakMinutes,
  );
  const backgroundRefreshIntervalMinutes = parseSettingNumber(
    backgroundRefreshIntervalInput,
    SETTINGS_NUMBER_RANGES.backgroundRefreshIntervalMinutes,
  );

  if (
    defaultDurationMinutes === null ||
    defaultNotificationMinutes === null ||
    pomodoroFocusMinutes === null ||
    pomodoroBreakMinutes === null ||
    backgroundRefreshIntervalMinutes === null
  ) {
    return null;
  }

  return {
    defaultDurationMinutes,
    defaultNotificationMinutes,
    pomodoroFocusMinutes,
    pomodoroBreakMinutes,
    backgroundRefreshIntervalMinutes,
  };
};

export const buildUpdatedSettings = ({
  settings,
  durationInput,
  notificationInput,
  pomodoroFocusInput,
  pomodoroBreakInput,
  backgroundRefreshIntervalInput,
  trainDelayEnabled,
  monitoredLines,
  visibleFeatures,
  menuOrder,
}: BuildUpdatedSettingsArgs): AppSettings | null => {
  const parsedNumbers = parseSettingsNumbers(
    durationInput,
    notificationInput,
    pomodoroFocusInput,
    pomodoroBreakInput,
    backgroundRefreshIntervalInput,
  );

  if (!parsedNumbers) {
    return null;
  }

  return {
    ...settings,
    ...parsedNumbers,
    trainDelay: {
      enabled: trainDelayEnabled,
      monitoredLines,
    },
    visibleFeatures,
    ...(menuOrder !== undefined && { menuOrder }),
  };
};

export const persistUpdatedSettings = ({
  updatedSettings,
  saveSettings,
  applyTheme,
}: PersistUpdatedSettingsArgs): boolean => {
  if (!updatedSettings) {
    return false;
  }

  saveSettings(updatedSettings);
  applyTheme(updatedSettings.theme);
  return true;
};

export type { ParsedSettingsNumbers };
