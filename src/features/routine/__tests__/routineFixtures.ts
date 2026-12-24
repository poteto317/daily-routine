import type { Routine } from "@/types/routine";

const createBaseRoutine = (): Routine => ({
  id: "r1",
  title: "朝のストレッチ",
  startTime: "07:00",
  duration: 30,
  category: "health",
  daysOfWeek: [1],
  isCompleted: false,
  sortOrder: 0,
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
});

export const createDragRoutine = createBaseRoutine;

export const createRoutine = (
  id: string,
  startTime: string,
  duration: number,
): Routine => ({
  ...createBaseRoutine(),
  id,
  title: id,
  startTime,
  duration,
  category: "other",
  createdAt: "2026-08-29T00:00:00.000Z",
  updatedAt: "2026-08-29T00:00:00.000Z",
});

export const makeRoutine = (id: string, startTime: string): Routine => ({
  ...createBaseRoutine(),
  id,
  title: `Routine ${id}`,
  startTime,
  category: "other",
});

export const createDailyRoutine = (): Routine => ({
  ...createBaseRoutine(),
  startTime: "09:00",
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

export const createCompletedRoutine = (): Routine => ({
  ...createBaseRoutine(),
  title: "朝活",
  startTime: "08:00",
  isCompleted: true,
  sortOrder: 1,
  createdAt: "2026-02-13T00:00:00.000Z",
  updatedAt: "2026-02-13T00:00:00.000Z",
});
