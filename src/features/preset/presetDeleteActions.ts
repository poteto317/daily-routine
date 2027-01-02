import type { Dispatch, SetStateAction } from "react";
import type { RoutinePreset } from "@/types/routine";
import { deleteWithUndo } from "@/lib/undo";
import { deletePreset, getPresets } from "./storage";
import { STORAGE_KEY_PRESETS } from "./storageKeys";
import { PRESET_MANAGER_MESSAGES } from "./presetManagerPresentation";

type DeletePresetHandlerArgs = {
  setPresets: Dispatch<SetStateAction<RoutinePreset[]>>;
};

export const createPresetDeleteHandler = ({
  setPresets,
}: DeletePresetHandlerArgs) => {
  return (presetId: string) => {
    const reload = () => setPresets(getPresets());
    deleteWithUndo({
      key: STORAGE_KEY_PRESETS,
      message: PRESET_MANAGER_MESSAGES.presetDeleted,
      remove: () => deletePreset(presetId),
      onRestored: reload,
    });
    reload();
  };
};
