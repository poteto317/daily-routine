type CreateWeightTrackerActionsResultParams = {
  handleDeleteRecord: (date: string) => void;
  handleSaveWeight: () => void;
};

export const createWeightTrackerActionsResult = ({
  handleDeleteRecord,
  handleSaveWeight,
}: CreateWeightTrackerActionsResultParams) => {
  return {
    handleDeleteRecord,
    handleSaveWeight,
  };
};
