import type { PresetItemActionParams } from "./usePresetItemActions";
import { usePresetItemActions } from "./usePresetItemActions";
import { usePresetDaySelectionAction } from "./usePresetDaySelectionAction";

export const usePresetManagerActionHandlers = (
  params: PresetItemActionParams,
) => {
  const { selectedDays, setSelectedDays } = params;
  const { handleApplyPreset, handleDeletePreset, handleDuplicatePreset } =
    usePresetItemActions(params);
  const { toggleDaySelection } = usePresetDaySelectionAction({
    selectedDays,
    setSelectedDays,
  });

  return {
    handleApplyPreset,
    handleDeletePreset,
    handleDuplicatePreset,
    toggleDaySelection,
  };
};
