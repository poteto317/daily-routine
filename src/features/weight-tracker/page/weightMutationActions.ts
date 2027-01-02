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

/** 入力欄が空のときだけ値を入れる。削除の後に書き始めた入力を、元に戻す操作で消さない */
const keepTypedInput =
  (setInput: (update: (current: string) => string) => void) =>
  (value: string) =>
    setInput((current) => current || value);

export const createDeleteWeightHandler = ({
  deleteWeight,
  ...reloadArgs
}: CreateDeleteHandlerArgs) => {
  const reloadData = createLoadWeightDataAction(reloadArgs);
  const onRestored = createLoadWeightDataAction({
    ...reloadArgs,
    setWeightInput: keepTypedInput(reloadArgs.setWeightInput),
    setNotesInput: keepTypedInput(reloadArgs.setNotesInput),
  });

  return (date: string) => {
    deleteWeightAndReload({
      date,
      message: WEIGHT_TRACKER_MESSAGES.recordDeleted(date),
      deleteWeight,
      reloadData,
      onRestored,
    });
  };
};
