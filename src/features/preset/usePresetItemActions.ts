import type { Dispatch, SetStateAction } from "react";
import type { RoutinePreset } from "@/types/routine";
import {
  type ApplyPresetHandlerArgs,
  createPresetApplyHandler,
} from "./presetApplyActions";
import { createPresetDeleteHandler } from "./presetDeleteActions";
import { createPresetDuplicateHandler } from "./presetDuplicateActions";

export type PresetItemActionParams = ApplyPresetHandlerArgs & {
  setPresets: Dispatch<SetStateAction<RoutinePreset[]>>;
};

export const usePresetItemActions = ({
  currentRoutines,
  presets,
  selectedPresetId,
  selectedDays,
  onApplyPreset,
  setPresets,
  setSelectedPresetId,
  setSelectedDays,
}: PresetItemActionParams) => {
  const handleDeletePreset = createPresetDeleteHandler({ setPresets });
  const handleApplyPreset = createPresetApplyHandler({
    currentRoutines,
    presets,
    selectedPresetId,
    selectedDays,
    onApplyPreset,
    setSelectedPresetId,
    setSelectedDays,
  });
  const handleDuplicatePreset = createPresetDuplicateHandler({
    presets,
    setPresets,
  });

  return {
    handleApplyPreset,
    handleDeletePreset,
    handleDuplicatePreset,
  };
};
