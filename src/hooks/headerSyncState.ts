import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";
import type { HeaderSyncDeps, HeaderSyncStatus } from "@/hooks/headerSyncDeps";

export type { HeaderSyncStatus };

const INITIAL_HEADER_SYNC_STATUS: HeaderSyncStatus = {
  isSyncing: false,
  lastSyncTime: null,
  localLastModified: null,
  remoteLastModified: null,
  hasRemoteChanges: false,
  hasLocalChanges: false,
  error: null,
};

/**
 * サーバー描画とハイドレーションの最初の描画で使う同期状態。
 * localStorage を読めないサーバーと同じ値にして、描画の食い違いを防ぐ。
 */
export const getServerHeaderSyncStatus = (): HeaderSyncStatus =>
  INITIAL_HEADER_SYNC_STATUS;

/**
 * ページロード時の副作用（残留した isSyncing: true のクリア）を実行する。
 * 結果は同期状態のストアに入り、購読している画面へ届く。
 */
export const initializeHeaderSyncState = (deps: HeaderSyncDeps): void => {
  if (typeof window === "undefined") return;
  deps.resetStaleSyncingState();
};

type RegisterHeaderSyncListenersArgs = {
  deps: HeaderSyncDeps;
};

/**
 * ローカルのデータが更新されたら、保存済みのリモート情報から同期状態を計算し直す。
 * 同期状態そのものの購読はストア（deps.subscribeSyncStatus）で行う。
 */
export const registerHeaderSyncListeners = ({
  deps,
}: RegisterHeaderSyncListenersArgs): (() => void) => {
  const handleLocalDataUpdated = () => {
    deps.scheduleRefreshSyncStatusFromStoredRemote();
  };

  window.addEventListener(LOCAL_DATA_UPDATED_AT_EVENT, handleLocalDataUpdated);

  return () => {
    window.removeEventListener(
      LOCAL_DATA_UPDATED_AT_EVENT,
      handleLocalDataUpdated,
    );
  };
};
