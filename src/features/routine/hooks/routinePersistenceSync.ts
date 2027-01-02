import { getCurrentUserId } from "@/lib/storage/core";
import { saveRoutines } from "@/features/routine/storage";
import type { Routine } from "@/types/routine";
import { syncRoutinesToFirebase as syncToFirebase } from "../helpers";
import { stripCompletionState } from "./routineStateModel";

export const syncRoutines = async (
  routines: Routine[],
  functionsUrl?: string,
  ownerUid = getCurrentUserId(),
): Promise<unknown> => {
  return syncToFirebase(routines, functionsUrl, ownerUid);
};

/** localStorage 保存後に他の useRoutines インスタンスへ変更を通知するイベント名 */
export const ROUTINES_SAVED_EVENT = "routines-saved" as const;

/** 保存済みのルーティンを、ほかの画面と通知のサーバーへ伝える */
export const publishRoutines = (
  routines: Routine[],
  functionsUrl = process.env.NEXT_PUBLIC_FUNCTIONS_URL,
  ownerUid = getCurrentUserId(),
): void => {
  // 他ページの useRoutines インスタンス（PresetPage → HomePage など）に変更を通知
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(ROUTINES_SAVED_EVENT));
  }

  void syncRoutines(routines, functionsUrl, ownerUid).catch(() => {
    // Sync failed silently
  });
};

export const saveAndSyncRoutines = (
  routines: Routine[],
  functionsUrl?: string,
  ownerUid = getCurrentUserId(),
): void => {
  if (ownerUid !== getCurrentUserId()) return;

  saveRoutines(stripCompletionState(routines));
  publishRoutines(routines, functionsUrl, ownerUid);
};
