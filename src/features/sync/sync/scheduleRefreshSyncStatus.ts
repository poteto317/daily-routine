import { getCurrentUserId } from "@/lib/storage/core";
import { refreshSyncStatusFromStoredRemote } from "./remoteStatus";

/** LOCAL_DATA_UPDATED 経路の trailing 待ち（ms） */
export const SYNC_STATUS_REFRESH_WAIT_MS = 300;

/** 最初の未処理通知からの上限（ms）。L-399 */
export const SYNC_STATUS_REFRESH_MAX_WAIT_MS = 1000;

let waitTimerId: ReturnType<typeof setTimeout> | null = null;
let maxWaitTimerId: ReturnType<typeof setTimeout> | null = null;
/** 現在のデバウンス窓の userId。発火時に違えば refresh しない */
let scheduledUserId: string | null | undefined = undefined;

const clearTimers = (): void => {
  if (waitTimerId !== null) {
    clearTimeout(waitTimerId);
    waitTimerId = null;
  }
  if (maxWaitTimerId !== null) {
    clearTimeout(maxWaitTimerId);
    maxWaitTimerId = null;
  }
};

const runScheduledRefresh = (): void => {
  const expectedUserId = scheduledUserId;
  scheduledUserId = undefined;
  clearTimers();
  if (getCurrentUserId() !== expectedUserId) return;
  refreshSyncStatusFromStoredRemote();
};

/**
 * LOCAL_DATA_UPDATED 向け。モジュール単一のスケジューラで再計算をまとめる。
 * 待ちと maxWait の早い方で 1 回走り、両タイマーを消して次の通知から数え直す。
 * userId が窓の途中で変わった再 schedule は、旧窓を捨てて新しい窓を張る。
 */
export const scheduleRefreshSyncStatusFromStoredRemote = (): void => {
  if (typeof window === "undefined") return;

  const userId = getCurrentUserId();
  if (scheduledUserId !== undefined && scheduledUserId !== userId) {
    clearTimers();
    scheduledUserId = undefined;
  }

  if (waitTimerId !== null) {
    clearTimeout(waitTimerId);
    waitTimerId = null;
  }
  waitTimerId = setTimeout(() => {
    waitTimerId = null;
    runScheduledRefresh();
  }, SYNC_STATUS_REFRESH_WAIT_MS);

  scheduledUserId = userId;

  if (maxWaitTimerId === null) {
    maxWaitTimerId = setTimeout(() => {
      maxWaitTimerId = null;
      runScheduledRefresh();
    }, SYNC_STATUS_REFRESH_MAX_WAIT_MS);
  }
};

/**
 * テストと明示破棄専用。Header / CloudSync の購読解除からは呼ばない。
 */
export const cancelScheduledRefreshSyncStatusFromStoredRemote = (): void => {
  clearTimers();
  scheduledUserId = undefined;
};
