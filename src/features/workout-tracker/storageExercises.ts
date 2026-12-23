import type { WorkoutExercise } from "@/types/routine";
import { generateId } from "@/lib/storage/core";
import {
  getWorkoutExercises,
  saveWorkoutExercises,
} from "./storageExerciseData";
import {
  createWorkoutExercise,
  renameWorkoutExerciseInList,
} from "./workoutExerciseMutations";
import {
  mergeDefaultWorkoutExercises,
  removeFromStoredExercises,
  renameInStoredExercises,
} from "./workoutExerciseOverlay";
import texts from "./locales/ja.json";

export {
  getWorkoutExercises,
  saveWorkoutExercises,
} from "./storageExerciseData";

/** 初期種目を重ねた一覧。画面の選択肢と入力の検証に使う */
export const listWorkoutExercises = (): WorkoutExercise[] =>
  mergeDefaultWorkoutExercises(getWorkoutExercises());

/** 種目の保存だけを行い、過去の記録には触れない。 */
export const addWorkoutExercise = (
  input: Pick<WorkoutExercise, "name" | "label">,
): WorkoutExercise => {
  const stored = getWorkoutExercises();
  const exercise = createWorkoutExercise(
    input,
    mergeDefaultWorkoutExercises(stored),
    generateId("workout-exercise"),
    new Date().toISOString(),
  );
  saveWorkoutExercises([...stored, exercise]);
  return exercise;
};

export const renameWorkoutExercise = (
  id: string,
  name: string,
): WorkoutExercise => {
  const stored = getWorkoutExercises();
  const listed = mergeDefaultWorkoutExercises(stored);
  const now = new Date().toISOString();
  const previous = listed.find((ex) => ex.id === id);
  if (!previous) throw new Error(texts.exercises.notFound);
  const updated = renameWorkoutExerciseInList(listed, id, name, now);
  saveWorkoutExercises(renameInStoredExercises(stored, previous, updated, now));
  return updated;
};

export const deleteWorkoutExercise = (id: string): void => {
  const stored = getWorkoutExercises();
  const target = mergeDefaultWorkoutExercises(stored).find(
    (ex) => ex.id === id,
  );
  if (!target) throw new Error(texts.exercises.notFound);
  saveWorkoutExercises(
    removeFromStoredExercises(stored, target, new Date().toISOString()),
  );
};
