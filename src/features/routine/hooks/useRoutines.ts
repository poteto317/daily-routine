"use client";

import {
  useState,
  useCallback,
  useEffect,
  useRef,
  type SetStateAction,
  type Dispatch,
} from "react";
import { type Routine } from "@/types/routine";
import { initializeRoutineStateWithMeta } from "./routineLifecycleState";
import { saveAndSyncRoutines } from "./routinePersistenceSync";
import { useBackgroundRefreshIntervalMs } from "./useBackgroundRefreshIntervalMs";
import { useRoutineStateSync } from "./useRoutineStateSync";
import { useRoutineMutations } from "./useRoutineMutations";
import { useRoutineQueries } from "./useRoutineQueries";
import type { UseRoutinesResult } from "./routineHookContract";
import { createUseRoutinesResult } from "./useRoutinesResult";
import { getCurrentUserId, markLocalDataChanged } from "@/lib/storage/core";

export const useRoutines = (): UseRoutinesResult => {
  // 初期化時に migrate/repair が発生したかを useState で保持（setter は使用しない）
  // useRef に render 中に書き込む形を避けるため、lazy initializer で両値を取得する
  const [
    { routines: initRoutines, didRepairOrMigrate: initDidRepairOrMigrate },
  ] = useState(() => initializeRoutineStateWithMeta());
  const [routinesState, setRoutinesState] = useState<Routine[]>(
    () => initRoutines,
  );
  const [ownerUid] = useState(getCurrentUserId);
  const backgroundRefreshIntervalMs = useBackgroundRefreshIntervalMs();

  // routinesRef は常に最新の routines を保持する。
  // setRoutines をラッパーにすることで、呼び出し元が誰であれ（sync/mutations/reorder）
  // 必ず routinesRef.current が即時更新され、同一 tick 内の連続操作でも stale state を参照しない。
  const routinesRef = useRef<Routine[]>(routinesState);
  const setRoutines: Dispatch<SetStateAction<Routine[]>> = useCallback(
    (action) => {
      const next =
        typeof action === "function" ? action(routinesRef.current) : action;
      routinesRef.current = next;
      setRoutinesState(next);
    },
    [],
  );

  // migrate/repair が発生した場合、skipLocalDataUpdatedAt: true で保存したため
  // タイムスタンプが未更新のまま。マウント後に1回だけ更新して sync 側に変更を伝える。
  useEffect(() => {
    if (initDidRepairOrMigrate) {
      markLocalDataChanged();
    }
  }, [initDidRepairOrMigrate]);

  useRoutineStateSync(setRoutines, routinesState, backgroundRefreshIntervalMs);

  // 通知はService Workerに一元化（クライアント側での直接送信は行わない）

  /**
   * ルーティンを保存してFirebaseに同期する共通処理
   */
  const saveAndSync = useCallback(
    (updated: Routine[]) => {
      saveAndSyncRoutines(
        updated,
        process.env.NEXT_PUBLIC_FUNCTIONS_URL,
        ownerUid,
      );
    },
    [ownerUid],
  );

  const mutations = useRoutineMutations(setRoutines, saveAndSync, routinesRef);
  const queries = useRoutineQueries(routinesState);

  return createUseRoutinesResult({
    mutations,
    queries,
    routines: routinesState,
  });
};
