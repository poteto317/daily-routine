import {
  getWorkoutExercises,
  getWorkoutRecordHistory,
  saveWorkoutExercises,
  saveWorkoutRecordHistory,
} from "@/features/workout-tracker/storage";
import {
  STORAGE_KEY_WORKOUT_EXERCISES,
  STORAGE_KEY_WORKOUT_RECORDS,
} from "@/features/workout-tracker/storageKeys";
import type { SyncFeatureEntry } from "./syncFeature";
import { syncFieldEntry } from "./syncFieldEntry";

/** 並び順がそのまま保存順になる。記録の保存に失敗したら種目は保存しない */
export const workoutSyncFeatures: readonly SyncFeatureEntry[] = [
  syncFieldEntry({
    key: "workoutRecordHistory",
    storageKey: STORAGE_KEY_WORKOUT_RECORDS,
    kind: "record",
    read: getWorkoutRecordHistory,
    write: saveWorkoutRecordHistory,
  }),
  syncFieldEntry({
    key: "workoutExercises",
    storageKey: STORAGE_KEY_WORKOUT_EXERCISES,
    kind: "array",
    read: getWorkoutExercises,
    write: saveWorkoutExercises,
  }),
];
