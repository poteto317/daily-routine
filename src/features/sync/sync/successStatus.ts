import type { SyncStatus } from "./types";

type SyncTimes = {
  lastSyncTime: number;
  localLastModified: number | null;
  remoteLastModified: number | null;
};

/** 送受信または一致確認が完了した時点の状態。時刻の正規化は操作ごとに行う。 */
export const buildSyncSuccessStatus = ({
  lastSyncTime,
  localLastModified,
  remoteLastModified,
}: SyncTimes): SyncStatus => ({
  isSyncing: false,
  lastSyncTime,
  localLastModified,
  remoteLastModified,
  hasRemoteChanges: false,
  hasLocalChanges: false,
  error: null,
});
