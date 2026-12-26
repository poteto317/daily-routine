import type { DailyHistory, Routine } from "@/types/routine";
import { shouldShowRoutineForDate } from "./storageVisibility";

type RoutineSnapshot = DailyHistory["routineSnapshots"][number];

const createRoutineSnapshots = (routines: Routine[]): RoutineSnapshot[] => {
  return routines.map((routine) => ({
    id: routine.id,
    title: routine.title,
    category: routine.category,
    startTime: routine.startTime,
    ...(routine.groupId ? { groupId: routine.groupId } : {}),
    ...(routine.weeklyGoal ? { weeklyGoal: { ...routine.weeklyGoal } } : {}),
  }));
};

export const buildDailyHistoryEntry = (
  date: string,
  completedRoutineIds: string[],
  routines: Routine[],
): DailyHistory => {
  const targetDate = new Date(date);
  const todaysRoutines = routines.filter((routine) =>
    shouldShowRoutineForDate(routine, targetDate),
  );

  return {
    date,
    completedRoutineIds,
    routineSnapshots: createRoutineSnapshots(todaysRoutines),
  };
};
