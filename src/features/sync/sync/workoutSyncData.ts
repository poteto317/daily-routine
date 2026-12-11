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
import type { SyncPayload } from "./types";

export type WorkoutSyncData = Pick<
  SyncPayload,
  "workoutExercises" | "workoutRecordHistory"
>;

export const collectWorkoutSyncData = (): WorkoutSyncData => ({
  workoutRecordHistory: getWorkoutRecordHistory(),
  workoutExercises: getWorkoutExercises(),
});

/** 古い端末の欠損・nullはローカルを保持し、明示された空は尊重する。 */
export const normalizeWorkoutSyncData = (
  data: Partial<WorkoutSyncData>,
): WorkoutSyncData => ({
  workoutRecordHistory: data.workoutRecordHistory ?? getWorkoutRecordHistory(),
  workoutExercises: data.workoutExercises ?? getWorkoutExercises(),
});

export const saveWorkoutSyncData = (data: WorkoutSyncData): void => {
  saveWorkoutRecordHistory(data.workoutRecordHistory);
  saveWorkoutExercises(data.workoutExercises);
};

export const hasWorkoutSyncData = (data: WorkoutSyncData): boolean =>
  data.workoutExercises.length > 0 ||
  Object.keys(data.workoutRecordHistory).length > 0;

export const workoutSyncFeature: SyncFeatureEntry = {
  payloadKeys: ["workoutRecordHistory", "workoutExercises"],
  storageKeys: [STORAGE_KEY_WORKOUT_RECORDS, STORAGE_KEY_WORKOUT_EXERCISES],
  collect: collectWorkoutSyncData,
  normalize: (partial) => normalizeWorkoutSyncData(partial),
  save: (normalized) => saveWorkoutSyncData(normalized as WorkoutSyncData),
  hasLocal: (data) => hasWorkoutSyncData(data),
};
