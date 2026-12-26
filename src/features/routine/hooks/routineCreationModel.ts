import type { Routine } from "@/types/routine";

import { getMaxSortOrder } from "./routineOrderModel";

export type RoutineCreateInput = Omit<
  Routine,
  "id" | "createdAt" | "updatedAt"
>;

export type RoutineBatchCreateInput = Omit<
  Routine,
  "id" | "sortOrder" | "createdAt" | "updatedAt"
>;

/** 曜日ごとに 1 件へ展開する。グループIDは、各ルーティンのIDより先に作る */
const expandRoutineByDay = ({
  routine,
  days,
  firstSortOrder,
  now,
}: {
  routine: RoutineBatchCreateInput;
  days: number[];
  firstSortOrder: number;
  now: string;
}): Routine[] => {
  const groupId = crypto.randomUUID();

  return days.map((day, index) => ({
    ...routine,
    id: crypto.randomUUID(),
    groupId,
    daysOfWeek: [day],
    sortOrder: firstSortOrder + index,
    isCompleted: false,
    createdAt: now,
    updatedAt: now,
  }));
};

export const createRoutinesForSingleInput = (
  previousRoutines: Routine[],
  routine: RoutineCreateInput,
): Routine[] => {
  return expandRoutineByDay({
    routine,
    days: routine.daysOfWeek,
    firstSortOrder: getMaxSortOrder(previousRoutines) + 1,
    now: new Date().toISOString(),
  });
};

export const createRoutinesForBatchInput = (
  previousRoutines: Routine[],
  routines: RoutineBatchCreateInput[],
): Routine[] => {
  let sortOrder = getMaxSortOrder(previousRoutines) + 1;
  const now = new Date().toISOString();

  return routines.flatMap((routine) => {
    const created = expandRoutineByDay({
      routine,
      days:
        routine.daysOfWeek.length > 0 ? routine.daysOfWeek : [1, 2, 3, 4, 5],
      firstSortOrder: sortOrder,
      now,
    });
    sortOrder += created.length;
    return created;
  });
};
