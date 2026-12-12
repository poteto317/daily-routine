import { useEffect, useState } from "react";
import type { HeaderSyncDeps } from "@/hooks/headerSyncDeps";
import {
  initializeHeaderSyncState,
  getInitialHeaderSyncStatus,
  registerHeaderSyncListeners,
  type HeaderSyncStatus,
} from "./headerSyncState";

export const useHeaderSyncStatus = (
  deps: HeaderSyncDeps,
): HeaderSyncStatus => {
  const [syncStatus, setSyncStatus] = useState(() =>
    getInitialHeaderSyncStatus(deps),
  );

  useEffect(() => {
    // リスナーを先に登録し、initializeHeaderSyncState が発火する
    // sync-status-changed イベントを確実に受け取れるようにする
    const cleanupListeners = registerHeaderSyncListeners({
      setSyncStatus,
      deps,
    });

    // 残留 isSyncing をクリアし、sync-status-changed イベント経由で状態を更新する
    initializeHeaderSyncState(deps);
    const unsubscribeRemote = deps.watchRemoteChanges(() => {});

    return () => {
      cleanupListeners();
      unsubscribeRemote();
    };
  }, [deps]);

  return syncStatus;
};
