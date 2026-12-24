import type { RoutinePreset } from "@/types/routine";
import { findPresetById } from "./presetLookup";

export type PresetEditState = {
  editingPresetId: string | null;
  editingPresetUpdatedAt: string | null;
  editPresetName: string;
  editPresetDescription: string;
  editSourceDay: number | null;
};

export const cancelPresetEdit = () => ({
  editingPresetId: null,
  editingPresetUpdatedAt: null,
  editPresetName: "",
  editPresetDescription: "",
  editSourceDay: null,
});

export const startPresetEdit = (
  presets: RoutinePreset[],
  presetId: string,
): PresetEditState => {
  const preset = findPresetById(presets, presetId);
  if (!preset) return cancelPresetEdit();

  return {
    editingPresetId: presetId,
    editingPresetUpdatedAt: preset.updatedAt,
    editPresetName: preset.name,
    editPresetDescription: preset.description ?? "",
    editSourceDay: null,
  };
};
