import type { Dispatch, SetStateAction } from "react";
import { WEIGHT_TRACKER_MESSAGES } from "./weightPagePresentation";
import { deleteWeightAndReload, saveWeightAndReload } from "./pageStateActions";
import {
  createLoadWeightDataAction,
  type WeightReloadArgs,
} from "./weightReloadActions";

type CreateSaveHandlerArgs = WeightReloadArgs & {
  setShowForm: Dispatch<SetStateAction<boolean>>;
  today: string;
  weightInput: string;
  notesInput: string;
  saveWeight: (date: string, weight: number, notes?: string) => void;
};

type CreateDeleteHandlerArgs = WeightReloadArgs & {
  deleteWeight: (date: string) => void;
};

export const createSaveWeightHandler = ({
  today,
  weightInput,
  notesInput,
  saveWeight,
  setShowForm,
  ...reloadArgs
}: CreateSaveHandlerArgs) => {
  const reloadData = createLoadWeightDataAction(reloadArgs);

  return () => {
    saveWeightAndReload({
      today,
      weightInput,
      notesInput,
      alertMessage: WEIGHT_TRACKER_MESSAGES.alertInvalidWeight,
      saveWeight,
      reloadData,
      closeForm: () => setShowForm(false),
    });
  };
};

export const createDeleteWeightHandler = ({
  deleteWeight,
  ...reloadArgs
}: CreateDeleteHandlerArgs) => {
  const reloadData = createLoadWeightDataAction(reloadArgs);

  return (date: string) => {
    deleteWeightAndReload({
      date,
      confirmMessage: WEIGHT_TRACKER_MESSAGES.confirmDeleteTemplate(date),
      deleteWeight,
      reloadData,
    });
  };
};
