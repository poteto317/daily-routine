import type { Dispatch, SetStateAction } from "react";
import type { RoutinePreset } from "@/types/routine";
import { duplicatePresetAndReload } from "./presetDuplicateWorkflow";

type DuplicatePresetHandlerArgs = {
  presets: RoutinePreset[];
  setPresets: Dispatch<SetStateAction<RoutinePreset[]>>;
};

export const createPresetDuplicateHandler = ({
  presets,
  setPresets,
}: DuplicatePresetHandlerArgs) => {
  return (presetId: string) => {
    const nextPresets = duplicatePresetAndReload(presets, presetId);
    if (!nextPresets) return;
    setPresets(nextPresets);
  };
};
