import type { Dispatch, SetStateAction } from "react";
import type { WeightHistory, WeightRecord } from "@/types/routine";
import {
  createWeightPageData,
  resetWeightFormInputs,
} from "./pageStateActions";

export type WeightReloadArgs = {
  setTodayRecord: Dispatch<SetStateAction<WeightRecord | null>>;
  setWeightInput: Dispatch<SetStateAction<string>>;
  setNotesInput: Dispatch<SetStateAction<string>>;
  setRecentRecords: Dispatch<SetStateAction<WeightRecord[]>>;
  getTodayWeightRecord: () => WeightRecord | null;
  getWeightHistory: () => WeightHistory;
};

export const createLoadWeightDataAction = (args: WeightReloadArgs) => {
  const {
    getTodayWeightRecord,
    getWeightHistory,
    setTodayRecord,
    setWeightInput,
    setNotesInput,
    setRecentRecords,
  } = args;

  return () => {
    const record = getTodayWeightRecord();
    const pageData = createWeightPageData(record, getWeightHistory());
    const formState = resetWeightFormInputs(record);

    setTodayRecord(pageData.todayRecord);
    setWeightInput(formState.weightInput);
    setNotesInput(formState.notesInput);
    setRecentRecords(pageData.recentRecords);
  };
};
