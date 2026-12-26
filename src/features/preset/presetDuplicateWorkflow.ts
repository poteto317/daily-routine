import type { RoutinePreset } from "@/types/routine";
import { addPreset, duplicatePreset, getPresets } from "./storage";
import { findPresetById } from "./presetLookup";

/** 複製して保存し、保存後の一覧を返す。対象が無い、または保存に失敗したら null */
export const duplicatePresetAndReload = (
  presets: RoutinePreset[],
  presetId: string,
): RoutinePreset[] | null => {
  const preset = findPresetById(presets, presetId);
  if (!preset || !addPreset(duplicatePreset(preset))) return null;

  return getPresets();
};
