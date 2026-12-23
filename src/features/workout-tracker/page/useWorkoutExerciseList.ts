import { useCallback, useEffect, useState } from "react";
import type { WorkoutExercise } from "@/types/routine";
import { listWorkoutExercises } from "../storage";
import { keepIfSameJson } from "./keepIfSameJson";
import { subscribeWorkoutStorage } from "./subscribeWorkoutStorage";

/** 種目の一覧を読み込み、保存や取り込みのたびに読み直す。 */
export const useWorkoutExerciseList = () => {
  const [exercises, setExercises] =
    useState<WorkoutExercise[]>(listWorkoutExercises);
  const reload = useCallback(() => {
    const next = listWorkoutExercises();
    setExercises((prev) => keepIfSameJson(prev, next));
  }, []);

  useEffect(() => subscribeWorkoutStorage(reload), [reload]);

  return { exercises, reload };
};
