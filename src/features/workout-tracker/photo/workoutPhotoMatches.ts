import type { WorkoutExercise } from "@/types/routine";
import type { WorkoutPhotoError } from "./toWorkoutPhotoError";

export type WorkoutPhotoIdentification =
  | { type: "idle" }
  | { type: "busy" }
  | { type: "selected"; exerciseId: string }
  | { type: "candidates"; exerciseIds: string[] }
  | { type: "cancelled" }
  | { type: "error"; error: WorkoutPhotoError };

// 応答順を保ち、同期で削除された種目は除外する。
export const matchWorkoutExercises = (
  exercises: WorkoutExercise[],
  ids: string[],
) => {
  const byId = new Map<string, WorkoutExercise>();
  for (const exercise of exercises) {
    if (!byId.has(exercise.id)) byId.set(exercise.id, exercise);
  }
  return ids.flatMap((id) => byId.get(id) ?? []);
};

export const resolveWorkoutPhotoView = (
  exercises: WorkoutExercise[],
  view: WorkoutPhotoIdentification,
) => {
  const selected =
    view.type === "selected"
      ? exercises.find((exercise) => exercise.id === view.exerciseId)
      : undefined;
  const candidates =
    view.type === "candidates"
      ? matchWorkoutExercises(exercises, view.exerciseIds)
      : [];
  const isEmpty =
    (view.type === "selected" && !selected) ||
    (view.type === "candidates" && candidates.length === 0);
  return { selected, candidates, isEmpty };
};
