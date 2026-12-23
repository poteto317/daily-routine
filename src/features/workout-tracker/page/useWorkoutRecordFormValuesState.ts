import { useState } from "react";
import { getTodayString } from "@/lib/storage/core";
import type { WorkoutLabel } from "@/types/routine";
import type { WorkoutRecordFormValues } from "../workoutRecordFormValidation";

const createInitialValues = (): WorkoutRecordFormValues => ({
  label: "strength",
  date: getTodayString(),
  exerciseId: "",
  weightKg: "",
  reps: "",
  sets: "1",
  caloriesBurned: "",
});

/**
 * 運動記録フォームの入力値のstateを管理する。
 */
export const useWorkoutRecordFormValuesState = () => {
  const [values, setValues] =
    useState<WorkoutRecordFormValues>(createInitialValues);
  // 写真の判定欄を作り直すためのキー。増やすと実行中の判定と表示中の候補を捨てる
  const [photoResetKey, setPhotoResetKey] = useState(0);
  const resetPhoto = () => setPhotoResetKey((prev) => prev + 1);

  const setField = <K extends keyof WorkoutRecordFormValues>(
    key: K,
    value: WorkoutRecordFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const setLabel = (label: WorkoutLabel) => {
    setValues((prev) => ({ ...prev, label, exerciseId: "" }));
    resetPhoto();
  };
  const setDate = (date: string) => setField("date", date);
  const setExerciseId = (exerciseId: string) => {
    setField("exerciseId", exerciseId);
    resetPhoto();
  };
  /** 写真の判定結果をセットする。判定欄の表示は残す */
  const applyIdentifiedExerciseId = (exerciseId: string) =>
    setField("exerciseId", exerciseId);
  const setWeightKg = (weightKg: string) => setField("weightKg", weightKg);
  const setReps = (reps: string) => setField("reps", reps);
  const setSets = (sets: string) => setField("sets", sets);
  const setCaloriesBurned = (caloriesBurned: string) =>
    setField("caloriesBurned", caloriesBurned);

  const resetValues = () => {
    setValues((prev) => ({ ...createInitialValues(), date: prev.date }));
    resetPhoto();
  };

  return {
    values,
    setLabel,
    setDate,
    setExerciseId,
    setWeightKg,
    setReps,
    setSets,
    setCaloriesBurned,
    resetValues,
    photoResetKey,
    applyIdentifiedExerciseId,
  };
};
