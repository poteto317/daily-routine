import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type WorkTrackerRunStateResultArgs = {
  clearStartTime: () => void;
  elapsedTime: number;
  getStartTime: () => Date | null;
  isRunning: boolean;
  setElapsedTime: Dispatch<SetStateAction<number>>;
  startTimer: () => void;
  stopTimer: () => void;
};

export const createWorkTrackerRunStateResult = (
  args: WorkTrackerRunStateResultArgs,
) =>
  pickFields(
    args,
    "clearStartTime",
    "elapsedTime",
    "getStartTime",
    "isRunning",
    "setElapsedTime",
    "startTimer",
    "stopTimer",
  );
