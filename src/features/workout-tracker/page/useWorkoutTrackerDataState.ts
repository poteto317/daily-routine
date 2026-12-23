import { subscribeWorkoutStorage } from "./subscribeWorkoutStorage";
import { useCallback, useEffect, useState } from "react";
import type { WorkoutRecord } from "@/types/routine";
import { getAllWorkoutRecords } from "../storage";
import { keepIfSameJson } from "./keepIfSameJson";
import { useWorkoutExerciseList } from "./useWorkoutExerciseList";

/**
 * 運動記録一覧の読み込み・stateを管理する。
 * 再読込で内容が同じ場合は前の参照を返し、再描画を省く。
 */
export const useWorkoutTrackerDataState = () => {
  const [records, setRecords] = useState<WorkoutRecord[]>(() =>
    getAllWorkoutRecords(),
  );
  const { exercises, reload: reloadExercises } = useWorkoutExerciseList();

  const reloadRecords = useCallback(() => {
    const next = getAllWorkoutRecords();
    setRecords((prev) => keepIfSameJson(prev, next));
  }, []);

  useEffect(() => subscribeWorkoutStorage(reloadRecords), [reloadRecords]);

  const reload = useCallback(() => {
    reloadRecords();
    reloadExercises();
  }, [reloadRecords, reloadExercises]);

  return { records, exercises, reload };
};
