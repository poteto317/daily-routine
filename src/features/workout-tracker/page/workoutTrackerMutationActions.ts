import type { WorkoutRecord } from "@/types/routine";
import { deleteWithUndo } from "@/lib/undo";
import { STORAGE_KEY_WORKOUT_RECORDS } from "../storageKeys";
import { buildWorkoutRecordDeletedMessage } from "../workoutRecordDeletedMessage";
import {
  addWorkoutRecord,
  deleteWorkoutRecord,
  listWorkoutExercises,
} from "../storage";
import {
  validateWorkoutRecordForm,
  type WorkoutRecordFormValues,
} from "../workoutRecordFormValidation";

type CreateAddWorkoutRecordHandlerParams = {
  resetForm: () => void;
  reload: () => void;
  setError: (error: string | null) => void;
};

/**
 * フォーム入力を検証し、有効なら永続化してフォームをリセット・一覧を再読込する。
 * 無効ならエラーメッセージを設定するだけで永続化は行わない。
 */
export const createAddWorkoutRecordHandler = ({
  resetForm,
  reload,
  setError,
}: CreateAddWorkoutRecordHandlerParams) => {
  return (values: WorkoutRecordFormValues) => {
    const result = validateWorkoutRecordForm(values, listWorkoutExercises());
    if (!result.valid) {
      setError(result.error);
      return;
    }

    try {
      addWorkoutRecord(result.record);
    } catch (error) {
      setError(error instanceof Error ? error.message : "");
      return;
    }
    setError(null);
    resetForm();
    reload();
  };
};

type CreateDeleteWorkoutRecordHandlerParams = {
  reload: () => void;
  setError?: (error: string | null) => void;
};

/**
 * 記録を削除し、一覧を再読込する。元に戻せるように知らせる。
 */
export const createDeleteWorkoutRecordHandler = ({
  reload,
  setError,
}: CreateDeleteWorkoutRecordHandlerParams) => {
  return (record: WorkoutRecord) => {
    try {
      deleteWithUndo({
        key: STORAGE_KEY_WORKOUT_RECORDS,
        message: buildWorkoutRecordDeletedMessage(record.exerciseName),
        remove: () => deleteWorkoutRecord(record.date, record.id),
        onRestored: reload,
      });
    } catch (error) {
      setError?.(error instanceof Error ? error.message : "");
      return;
    }
    reload();
  };
};
