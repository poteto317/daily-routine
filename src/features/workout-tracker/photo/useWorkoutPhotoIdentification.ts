import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isAppCheckReady } from "@/lib/firebase";
import type { WorkoutExercise } from "@/types/routine";
import { requestWorkoutExerciseIds } from "./identifyWorkoutExerciseApi";
import { prepareWorkoutPhoto } from "./prepareWorkoutPhoto";
import {
  toWorkoutPhotoError,
  type WorkoutPhotoError,
} from "./toWorkoutPhotoError";
import { useWorkoutPhotoAuth } from "./useWorkoutPhotoAuth";

export type WorkoutPhotoIdentification =
  | { type: "idle" }
  | { type: "busy" }
  | { type: "selected"; exerciseId: string }
  | { type: "candidates"; exerciseIds: string[] }
  | { type: "error"; error: WorkoutPhotoError };

const IDLE: WorkoutPhotoIdentification = { type: "idle" };

/**
 * 写真から種目を判定する操作と、その状態を管理する。
 * ログイン状態が変わった後やアンマウント後に終わった要求の結果は捨てる。
 */
export const useWorkoutPhotoIdentification = (
  exercises: WorkoutExercise[],
  onSelectAction: (exerciseId: string) => void,
) => {
  const { status, generation, generationRef } = useWorkoutPhotoAuth();
  const [result, setResult] = useState<{
    generation: number;
    view: WorkoutPhotoIdentification;
  }>({ generation: 0, view: IDLE });
  // 実行中の要求。二重送信を防ぎ、後から始めた要求と区別する
  const requestRef = useRef<{ generation: number } | null>(null);
  const mountedRef = useRef(true);
  // 応答の時点の種目と反映先を使うため、描画のたびに控える
  const latestRef = useRef({ exercises, onSelectAction });
  useLayoutEffect(() => {
    latestRef.current = { exercises, onSelectAction };
  });
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const filterCurrentIds = (ids: string[]) =>
    ids.filter((id) =>
      latestRef.current.exercises.some((exercise) => exercise.id === id),
    );

  const selectExercise = (exerciseId: string) => {
    if (filterCurrentIds([exerciseId]).length === 0) return;
    latestRef.current.onSelectAction(exerciseId);
  };

  const identify = async (file: File) => {
    if (requestRef.current?.generation === generationRef.current) return;
    const request = { generation: generationRef.current };
    const isStale = () =>
      !mountedRef.current ||
      requestRef.current !== request ||
      request.generation !== generationRef.current;
    const show = (view: WorkoutPhotoIdentification) =>
      setResult({ generation: request.generation, view });

    if (!isAppCheckReady()) {
      show({ type: "error", error: "appCheck" });
      return;
    }

    requestRef.current = request;
    show({ type: "busy" });
    try {
      const image = await prepareWorkoutPhoto(file);
      if (isStale()) return;
      const ids = await requestWorkoutExerciseIds(
        image,
        latestRef.current.exercises,
      );
      if (isStale()) return;
      const matched = filterCurrentIds(ids);
      if (matched.length === 1) {
        latestRef.current.onSelectAction(matched[0]);
        show({ type: "selected", exerciseId: matched[0] });
      } else {
        show({ type: "candidates", exerciseIds: matched });
      }
    } catch (error) {
      if (isStale()) return;
      show({ type: "error", error: toWorkoutPhotoError(error) });
    }
    requestRef.current = null;
  };

  // ログイン状態が変わる前の結果は表示しない
  const view = result.generation === generation ? result.view : IDLE;
  // 同期や別タブで削除・改名されうるので、表示する種目は現在の一覧から引く
  const findExercise = (id: string) =>
    exercises.find((exercise) => exercise.id === id);
  const selected =
    view.type === "selected" ? findExercise(view.exerciseId) : undefined;
  const candidates =
    view.type === "candidates"
      ? view.exerciseIds.flatMap((id) => findExercise(id) ?? [])
      : [];
  const isEmpty =
    (view.type === "selected" && !selected) ||
    (view.type === "candidates" && candidates.length === 0);

  return {
    status,
    view,
    selected,
    candidates,
    isEmpty,
    identify,
    selectExercise,
  };
};
