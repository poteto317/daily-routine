import type { WeightPageActionBindings } from "./weightPageActionBindings";
import { createWeightTrackerActionsResult } from "./weightTrackerActionsResult";
import { useWeightTrackerMutationActions } from "./useWeightTrackerMutationActions";

export const useWeightTrackerActions = (params: WeightPageActionBindings) => {
  const { handleDeleteRecord, handleSaveWeight } =
    useWeightTrackerMutationActions(params);

  return createWeightTrackerActionsResult({
    handleDeleteRecord,
    handleSaveWeight,
  });
};
