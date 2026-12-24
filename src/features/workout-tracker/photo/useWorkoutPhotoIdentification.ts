import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isAppCheckReady } from "@/lib/firebase";
import type { WorkoutExercise } from "@/types/routine";
import { requestWorkoutExerciseIds } from "./identifyWorkoutExerciseApi";
import { prepareWorkoutPhoto } from "./prepareWorkoutPhoto";
import { toWorkoutPhotoError } from "./toWorkoutPhotoError";
import { useWorkoutPhotoAuth } from "./useWorkoutPhotoAuth";

import {
  type WorkoutPhotoIdentification,
  matchWorkoutExercises,
  resolveWorkoutPhotoView,
} from "./workoutPhotoMatches";
export type { WorkoutPhotoIdentification } from "./workoutPhotoMatches";

const IDLE: WorkoutPhotoIdentification = { type: "idle" };

/**
 * 写真から種目を判定する操作と、その状態を管理する。
 * ログイン状態が変わった後やアンマウント後に終わった要求の結果は捨て、
 * 送信中なら通信も止める。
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
  const requestRef = useRef<{
    generation: number;
    controller: AbortController;
  } | null>(null);
  // 応答の時点の種目と反映先を使うため、描画のたびに控える
  const latestRef = useRef({ exercises, onSelectAction });
  useLayoutEffect(() => {
    latestRef.current = { exercises, onSelectAction };
  });
  useEffect(() => {
    const abortRequest = () => requestRef.current?.controller.abort();
    return abortRequest;
  }, []);
  // ログイン状態が変わったら、前の状態で始めた要求を中止する。
  // 描画より先に、変わった後の要求が始まっていることがあるので、世代を確かめる
  useEffect(
    () => () => {
      const request = requestRef.current;
      if (request?.generation === generation) request.controller.abort();
    },
    [generation],
  );

  const selectExercise = (exerciseId: string) => {
    if (
      !latestRef.current.exercises.some(
        (exercise) => exercise.id === exerciseId,
      )
    )
      return;
    latestRef.current.onSelectAction(exerciseId);
  };

  const identify = async (file: File) => {
    if (requestRef.current?.generation === generationRef.current) return;
    const controller = new AbortController();
    const request = { generation: generationRef.current, controller };
    const isStale = () =>
      controller.signal.aborted || request.generation !== generationRef.current;
    const show = (view: WorkoutPhotoIdentification) =>
      setResult({ generation: request.generation, view });

    if (!isAppCheckReady()) {
      show({ type: "error", error: "appCheck" });
      return;
    }

    // 残っているのは、ログイン状態が変わる前の要求だけ
    requestRef.current?.controller.abort();
    requestRef.current = request;
    show({ type: "busy" });
    try {
      const image = await prepareWorkoutPhoto(file, controller.signal);
      if (isStale()) return;
      const ids = await requestWorkoutExerciseIds(
        image,
        latestRef.current.exercises,
        controller.signal,
      );
      if (isStale()) return;
      const matched = matchWorkoutExercises(
        latestRef.current.exercises,
        ids,
      ).map((exercise) => exercise.id);
      if (matched.length === 1) {
        latestRef.current.onSelectAction(matched[0]);
        show({ type: "selected", exerciseId: matched[0] });
      } else {
        show({ type: "candidates", exerciseIds: matched });
      }
    } catch (error) {
      if (isStale()) return;
      show({ type: "error", error: toWorkoutPhotoError(error) });
    } finally {
      // SDK の時間切れでは送信が続くので、終わったら理由を問わず止める
      controller.abort();
      if (requestRef.current === request) requestRef.current = null;
    }
  };

  const cancel = () => {
    const request = requestRef.current;
    if (request?.generation !== generationRef.current) return;
    requestRef.current = null;
    request.controller.abort();
    setResult({ generation: request.generation, view: { type: "cancelled" } });
  };

  // ログイン状態が変わる前の結果は表示しない
  const view = result.generation === generation ? result.view : IDLE;
  // 同期や別タブで削除・改名されうるので、表示する種目は現在の一覧から引く
  return {
    status,
    view,
    ...resolveWorkoutPhotoView(exercises, view),
    identify,
    cancel,
    selectExercise,
  };
};
