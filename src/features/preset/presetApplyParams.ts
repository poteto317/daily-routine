import type { Routine, RoutinePreset } from "@/types/routine";
export type ApplyPreset = (
  routines: Omit<Routine, "id" | "sortOrder" | "createdAt" | "updatedAt">[],
  targetDays: number[],
) => void;
export type PresetSelection = {
  currentRoutines: Routine[];
  presets: RoutinePreset[];
  selectedPresetId: string | null;
  selectedDays: Set<number>;
  onApplyPreset: ApplyPreset;
};
export type PresetManagerProps = {
  currentRoutines: Routine[];
  onApplyPreset: ApplyPreset;
};
