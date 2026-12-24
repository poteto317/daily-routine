import type { WeightPageActionBindings } from "./weightPageActionBindings";
import { createWeightTrackerActionsResult } from "./weightTrackerActionsResult";
import { useWeightTrackerMutationActions } from "./useWeightTrackerMutationActions";
import { useWeightTrackerReloadAction } from "./useWeightTrackerReloadAction";

export const useWeightTrackerActions = (params: WeightPageActionBindings) => {
  const { setTodayRecord, setWeightInput, setNotesInput, setRecentRecords } =
    params;
  const { reloadWeightData } = useWeightTrackerReloadAction({
    setTodayRecord,
    setWeightInput,
    setNotesInput,
    setRecentRecords,
  });
  const { handleDeleteRecord, handleSaveWeight } =
    useWeightTrackerMutationActions(params);

  return createWeightTrackerActionsResult({
    handleDeleteRecord,
    handleSaveWeight,
    reloadWeightData,
  });
};
