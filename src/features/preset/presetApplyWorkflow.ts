import { getRoutinesOnDays } from "@/features/routine";
import type { PresetSelection } from "./presetApplyParams";
import { createRoutinesFromPreset } from "./storage";
import { canApplyPreset } from "./presetApplySelectionValidation";
import { findPresetById } from "./presetLookup";

type PresetApplyFailureReason =
  "invalid-selection" | "preset-not-found" | "empty-preset" | "cancelled";

/** 適用すると既存のルーティンが消えるときに、確認する内容 */
export type PresetReplaceSummary = {
  presetName: string;
  /** 適用先のうち、ルーティンがある曜日（昇順） */
  days: number[];
  routineCount: number;
};

type PresetApplyResult =
  | { applied: true; presetName: string; failureReason: null }
  | {
      applied: false;
      presetName: null;
      failureReason: PresetApplyFailureReason;
    };

export const applyPresetSelection = (
  params: PresetSelection & {
    confirmReplace: (summary: PresetReplaceSummary) => boolean;
  },
): PresetApplyResult => {
  const {
    currentRoutines,
    presets,
    selectedPresetId,
    selectedDays,
    onApplyPreset,
    confirmReplace,
  } = params;

  if (!canApplyPreset(selectedPresetId, selectedDays)) {
    return {
      applied: false,
      presetName: null,
      failureReason: "invalid-selection",
    };
  }

  const preset = findPresetById(presets, selectedPresetId);
  if (!preset) {
    return {
      applied: false,
      presetName: null,
      failureReason: "preset-not-found",
    };
  }
  if (preset.routineTemplates.length === 0) {
    return { applied: false, presetName: null, failureReason: "empty-preset" };
  }

  const days = Array.from(selectedDays);
  const replaced = getRoutinesOnDays(currentRoutines, days);
  if (replaced.length > 0) {
    const confirmed = confirmReplace({
      presetName: preset.name,
      days: days
        .filter((day) => getRoutinesOnDays(replaced, [day]).length > 0)
        .sort((a, b) => a - b),
      routineCount: replaced.length,
    });
    if (!confirmed) {
      return {
        applied: false,
        presetName: null,
        failureReason: "cancelled",
      };
    }
  }

  onApplyPreset(createRoutinesFromPreset(preset, days), days);

  return { applied: true, presetName: preset.name, failureReason: null };
};
