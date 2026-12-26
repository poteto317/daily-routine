import type { Dispatch, SetStateAction } from "react";
import type { Routine } from "@/types/routine";
import { useRoutineForegroundSync } from "./useRoutineForegroundSync";
import { useRoutineSavedSync } from "./useRoutineSavedSync";

type SetRoutines = Dispatch<SetStateAction<Routine[]>>;

export const useRoutineStateSync = (
  setRoutines: SetRoutines,
  routines: Routine[],
  backgroundRefreshIntervalMs: number,
): void => {
  useRoutineForegroundSync(setRoutines, routines, backgroundRefreshIntervalMs);
  useRoutineSavedSync(setRoutines);
};
