import { pickFields } from "@/lib/pickFields";
import type { Routine } from "@/types/routine";

type RoutineDisplayResultArgs = {
  displayRoutines: Routine[];
  todayRoutines: Routine[];
  sortedRoutines: Routine[];
  totalMinutes: number;
  completedMinutes: number;
  progressPercentage: number;
};

export const createRoutineDisplayResult = (args: RoutineDisplayResultArgs) =>
  pickFields(
    args,
    "displayRoutines",
    "todayRoutines",
    "sortedRoutines",
    "totalMinutes",
    "completedMinutes",
    "progressPercentage",
  );
