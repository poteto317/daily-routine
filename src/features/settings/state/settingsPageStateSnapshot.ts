import type { AppSettings } from "@/types/routine";
import { buildUpdatedSettings } from "./settingsPageStateActions";
import type { VisibleFeaturesState } from "./featureVisibility";
import type {
  SettingsFormState,
  TrainDelayState,
} from "./settingsPageStateResult";

export type SettingsPersistenceInputs = {
  form: Pick<
    SettingsFormState,
    | "settings"
    | "durationInput"
    | "notificationInput"
    | "pomodoroFocusInput"
    | "pomodoroBreakInput"
    | "backgroundRefreshIntervalInput"
  >;
  trainDelay: Pick<TrainDelayState, "trainDelayEnabled" | "monitoredLines">;
};

type CreateUpdatedSettingsSnapshotArgs = SettingsPersistenceInputs & {
  visibleFeatures: VisibleFeaturesState;
  menuOrder?: string[];
};

export const createUpdatedSettingsSnapshot = ({
  form,
  trainDelay,
  visibleFeatures,
  menuOrder,
}: CreateUpdatedSettingsSnapshotArgs): AppSettings | null => {
  return buildUpdatedSettings({
    settings: form.settings,
    durationInput: form.durationInput,
    notificationInput: form.notificationInput,
    pomodoroFocusInput: form.pomodoroFocusInput,
    pomodoroBreakInput: form.pomodoroBreakInput,
    backgroundRefreshIntervalInput: form.backgroundRefreshIntervalInput,
    trainDelayEnabled: trainDelay.trainDelayEnabled,
    monitoredLines: trainDelay.monitoredLines,
    visibleFeatures,
    menuOrder,
  });
};
