import type { Dispatch, SetStateAction } from "react";
import type { PresetSelection } from "./presetApplyParams";
import { applyPresetSelection } from "./presetApplyWorkflow";
import { DAY_LABELS } from "./presetConstants";
import { PRESET_MANAGER_MESSAGES } from "./presetManagerPresentation";

export type ApplyPresetHandlerArgs = PresetSelection & {
  setSelectedPresetId: Dispatch<SetStateAction<string | null>>;
  setSelectedDays: Dispatch<SetStateAction<Set<number>>>;
};

export const createPresetApplyHandler = ({
  currentRoutines,
  presets,
  selectedPresetId,
  selectedDays,
  onApplyPreset,
  setSelectedPresetId,
  setSelectedDays,
}: ApplyPresetHandlerArgs) => {
  return () => {
    const result = applyPresetSelection({
      currentRoutines,
      presets,
      selectedPresetId,
      selectedDays,
      onApplyPreset,
      confirmReplace: ({ presetName, days, routineCount }) =>
        window.confirm(
          PRESET_MANAGER_MESSAGES.confirmApplyPreset({
            presetName,
            dayLabels: days.map((day) => DAY_LABELS[day]),
            routineCount,
          }),
        ),
    });
    if (!result.applied) {
      if (result.failureReason === "invalid-selection") {
        window.alert(PRESET_MANAGER_MESSAGES.alertNoSelectionForApply);
      }
      if (result.failureReason === "empty-preset") {
        window.alert(PRESET_MANAGER_MESSAGES.alertEmptyPreset);
      }
      return;
    }

    window.alert(PRESET_MANAGER_MESSAGES.alertPresetApplied(result.presetName));
    setSelectedPresetId(null);
    setSelectedDays(new Set());
  };
};
