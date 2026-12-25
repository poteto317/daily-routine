import type { PresetManagerProps } from "./presetApplyParams";
import { usePresetCreationState } from "./usePresetCreationState";
import { usePresetEditState } from "./usePresetEditState";
import { usePresetManagerActionHandlers } from "./usePresetManagerActionHandlers";
import { usePresetManagerBaseState } from "./usePresetManagerBaseState";

export const usePresetManagerState = ({
  currentRoutines,
  onApplyPreset,
}: PresetManagerProps) => {
  const baseState = usePresetManagerBaseState();
  const creationState = usePresetCreationState({
    currentRoutines,
    setPresets: baseState.setPresets,
  });
  const editState = usePresetEditState({
    currentRoutines,
    presets: baseState.presets,
    setPresets: baseState.setPresets,
    setSelectedPresetId: baseState.setSelectedPresetId,
    setSelectedDays: baseState.setSelectedDays,
  });
  const actionHandlers = usePresetManagerActionHandlers({
    currentRoutines,
    presets: baseState.presets,
    selectedPresetId: baseState.selectedPresetId,
    selectedDays: baseState.selectedDays,
    onApplyPreset,
    setPresets: baseState.setPresets,
    setSelectedPresetId: baseState.setSelectedPresetId,
    setSelectedDays: baseState.setSelectedDays,
  });

  return {
    presets: baseState.presets,
    selectedPresetId: baseState.selectedPresetId,
    selectedDays: baseState.selectedDays,
    setSelectedPresetId: baseState.setSelectedPresetId,
    ...actionHandlers,
    ...creationState,
    ...editState,
  };
};
