import type { Dispatch, SetStateAction } from "react";
import type { WeightRecord } from "@/types/routine";

type SetValue<T> = Dispatch<SetStateAction<T>>;

export type WeightPageActionBindings = {
  weightInput: string;
  notesInput: string;
  setTodayRecord: SetValue<WeightRecord | null>;
  setWeightInput: SetValue<string>;
  setNotesInput: SetValue<string>;
  setShowForm: SetValue<boolean>;
  setRecentRecords: SetValue<WeightRecord[]>;
};

export const createWeightPageActionBindings = ({
  weightInput,
  notesInput,
  setTodayRecord,
  setWeightInput,
  setNotesInput,
  setShowForm,
  setRecentRecords,
}: WeightPageActionBindings) => {
  return {
    weightInput,
    notesInput,
    setTodayRecord,
    setWeightInput,
    setNotesInput,
    setShowForm,
    setRecentRecords,
  };
};
