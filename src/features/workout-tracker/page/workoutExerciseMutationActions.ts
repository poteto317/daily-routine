import { clearUndoOffer, deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_WORKOUT_EXERCISES } from "../storageKeys";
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
}: WorkoutExerciseActionContext & {
  setError: (error: string | null) => void;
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
  // 追加・改名した後に元へ戻すと、同じ名前の種目が 2 件できることがある
  const add = (name: string) =>
    run(() => {
      addWorkoutExercise({ name, label });
      clearUndoOffer();
    });
  const rename = (id: string, name: string) =>
    run(() => {
      renameWorkoutExercise(id, name);
      clearUndoOffer();
    });
  const remove = (exercise: WorkoutExercise) =>
    run(() =>
      deleteWithUndo({
        key: STORAGE_KEY_WORKOUT_EXERCISES,
        message: texts.exercises.deletedTemplate.replace(
          "{name}",
          () => exercise.name,
        ),
        remove: () => deleteWorkoutExercise(exercise.id),
        onRestored: reload,
      }),
    );
  return { add, rename, remove };
};
