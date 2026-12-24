import {
  findGroupedItem,
  appendGroupedItem,
  replaceGroupedItem,
} from "../groupedItems";
import type { SyncDocData } from "../../syncDoc";
import { readObject } from "../dataAccess";
import { notFound } from "../../errors";
import type {
  WorkoutHistory,
  WorkoutRecord,
  WorkoutLabel,
} from "./workoutTypes";
export const readWorkoutHistory = (data: SyncDocData): WorkoutHistory =>
  readObject(data, "workoutRecordHistory") as WorkoutHistory;

export const findWorkoutRecord = (
  history: WorkoutHistory,
  id: string | undefined,
) => {
  const found = findGroupedItem(history, id);
  if (found) return { key: found.key, record: found.item };
  throw notFound("運動記録");
};
export const removeFromHistory = (
  history: WorkoutHistory,
  key: string,
  id: string,
): WorkoutHistory => {
  const next = { ...history };
  const remaining = history[key].filter((record) => record.id !== id);
  if (remaining.length) next[key] = remaining;
  else delete next[key];
  return next;
};

export const appendWorkoutRecord = (
  history: WorkoutHistory,
  record: WorkoutRecord,
): WorkoutHistory => appendGroupedItem(history, record.date, record);

export const replaceWorkoutRecord = (
  history: WorkoutHistory,
  key: string,
  record: WorkoutRecord,
): WorkoutHistory =>
  record.date === key
    ? replaceGroupedItem(history, key, record)
    : appendWorkoutRecord(removeFromHistory(history, key, record.id), record);

export const listWorkoutRecords = (
  history: WorkoutHistory,
  filters: { date?: string; label?: WorkoutLabel; exerciseId?: string },
): WorkoutRecord[] =>
  Object.values(history)
    .flat()
    .filter(
      (record) =>
        (filters.date === undefined || record.date === filters.date) &&
        (filters.label === undefined || record.label === filters.label) &&
        (filters.exerciseId === undefined ||
          record.exerciseId === filters.exerciseId),
    )
    .sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id),
    );
