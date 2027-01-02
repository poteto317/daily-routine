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

/** 読み直した値をそのまま渡すので、入力欄は文字列を受け取れればよい */
type LoadWeightDataArgs = Omit<
  WeightReloadArgs,
  "setWeightInput" | "setNotesInput"
> & {
  setWeightInput: (value: string) => void;
  setNotesInput: (value: string) => void;
};

export const createLoadWeightDataAction = (args: LoadWeightDataArgs) => {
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
