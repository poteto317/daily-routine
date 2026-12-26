import type { WorkoutExercise } from "@/types/routine";
import type {
  WorkoutExerciseActionContext,
  WorkoutExerciseActions,
} from "./workoutExerciseActionTypes";
import {
  addWorkoutExercise,
  renameWorkoutExercise,
  deleteWorkoutExercise,
} from "../storage";
import texts from "../locales/ja.json";

/** 保存成功後に一覧を更新する操作を組み立てる。 */
export const createWorkoutExerciseMutationActions = ({
  label,
  reload,
  setError,
  confirm,
}: WorkoutExerciseActionContext & {
  setError: (error: string | null) => void;
  confirm: (message: string) => boolean;
}): Omit<WorkoutExerciseActions, "error"> => {
  const run = (action: () => void): boolean => {
    try {
      action();
      setError(null);
      reload();
      return true;
    } catch (error) {
      setError(
        error instanceof Error ? error.message : texts.exercises.saveFailed,
      );
      return false;
    }
  };
  const add = (name: string) =>
    run(() => {
      addWorkoutExercise({ name, label });
    });
  const rename = (id: string, name: string) =>
    run(() => {
      renameWorkoutExercise(id, name);
    });
  const remove = (exercise: WorkoutExercise) => {
    if (
      !confirm(
        texts.exercises.confirmDelete.replace("{name}", () => exercise.name),
      )
    )
      return false;
    return run(() => deleteWorkoutExercise(exercise.id));
  };
  return { add, rename, remove };
};
