import { subscribeWorkoutStorage } from "./subscribeWorkoutStorage";
import { useCallback, useEffect, useState } from "react";
import type { WorkoutRecord, WorkoutExercise } from "@/types/routine";
import { getAllWorkoutRecords, getWorkoutExercises } from "../storage";

// 内容比較は JSON.stringify で行う。キーの並びに依存するため、並びが変わると「変更あり」と判定されるが、再描画が余分に起きるだけで表示は誤らない。
// 予算側（useBudgetAllowanceState）は項目ごとに比較するが、運動記録は項目が多く追加されやすいため全体比較にした。
const isSameJson = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * 運動記録一覧の読み込み・stateを管理する。
 * 再読込で内容が同じ場合は前の参照を返し、再描画を省く。
 */
export const useWorkoutTrackerDataState = () => {
  const [records, setRecords] = useState<WorkoutRecord[]>(() =>
    getAllWorkoutRecords(),
  );

  const [exercises, setExercises] =
    useState<WorkoutExercise[]>(getWorkoutExercises);

  const reload = useCallback(() => {
    const nextRecords = getAllWorkoutRecords();
    const nextExercises = getWorkoutExercises();
    setRecords((prev) => (isSameJson(prev, nextRecords) ? prev : nextRecords));
    setExercises((prev) =>
      isSameJson(prev, nextExercises) ? prev : nextExercises,
    );
  }, []);

  useEffect(() => subscribeWorkoutStorage(reload), [reload]);

  return { records, exercises, reload };
};
