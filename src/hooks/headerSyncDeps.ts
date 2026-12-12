/** ヘッダー同期の状態。features の SyncStatus と同じフィールドを持つ */
export type HeaderSyncStatus = {
  isSyncing: boolean;
  lastSyncTime: number | null;
  localLastModified?: number | null;
  remoteLastModified?: number | null;
  hasRemoteChanges: boolean;
  hasLocalChanges?: boolean;
  error: string | null;
};

/** ヘッダー同期が features から受け取る操作 */
export type HeaderSyncDeps = {
  getSyncStatus: () => HeaderSyncStatus;
  resetStaleSyncingState: () => void;
  scheduleRefreshSyncStatusFromStoredRemote: () => void;
  watchRemoteChanges: (callback: (hasChanges: boolean) => void) => () => void;
  uploadToFirestore: (options: { warnOnLargePayload: true }) => Promise<void>;
  downloadFromFirestore: (options: { reload: false }) => Promise<void>;
  isSyncUploadCancelledError: (error: unknown) => boolean;
};
