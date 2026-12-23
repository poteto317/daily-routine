import type { SyncDocData } from "../../syncDoc";
import { readArray } from "../dataAccess";
import { invalidField } from "../../validation/fieldError";
import { notFound } from "../../errors";
import type { WorkoutExercise } from "./workoutTypes";

export const readExercises = (data: SyncDocData): WorkoutExercise[] =>
  readArray<WorkoutExercise>(data, "workoutExercises");
/** 削除の印を除いた種目。書き戻しには readExercises の全件を使う。 */
export const activeExercises = (
  exercises: WorkoutExercise[],
): WorkoutExercise[] => exercises.filter((ex) => !ex.deleted);
const DEFAULT_EXERCISE_ID_PREFIX = "workout-default-";
/** 初期種目は取り除くとアプリ側で初期値に戻るため、削除の印を残す。 */
export const removeExercise = (
  exercises: WorkoutExercise[],
  target: WorkoutExercise,
  now: Date,
): WorkoutExercise[] =>
  target.id.startsWith(DEFAULT_EXERCISE_ID_PREFIX)
    ? exercises.map((ex) =>
        ex.id === target.id
          ? { ...ex, deleted: true, updatedAt: now.toISOString() }
          : ex,
      )
    : exercises.filter((ex) => ex.id !== target.id);
/** 新規・付け替え時だけ参照先を検証し、削除後の履歴更新は妨げない。 */
export const resolveExercise = (
  data: SyncDocData,
  id: string,
): WorkoutExercise => {
  const exercise = activeExercises(readExercises(data)).find(
    (ex) => ex.id === id,
  );
  if (!exercise) throw invalidField("exerciseId", "存在しない種目です");
  return exercise;
};
export const findExercise = (
  exercises: WorkoutExercise[],
  id: string | undefined,
): WorkoutExercise => {
  const exercise = activeExercises(exercises).find((ex) => ex.id === id);
  if (!exercise) throw notFound("種目");
  return exercise;
};
