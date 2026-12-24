import { pickFields } from "@/lib/pickFields";
import type { Routine } from "@/types/routine";

type RoutineDisplayProgressResultArgs = {
  completedMinutes: number;
  progressPercentage: number;
  todayRoutines: Routine[];
  totalMinutes: number;
};

export const createRoutineDisplayProgressResult = (
  args: RoutineDisplayProgressResultArgs,
) =>
  pickFields(
    args,
    "todayRoutines",
    "totalMinutes",
    "completedMinutes",
    "progressPercentage",
  );
