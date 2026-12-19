import { useEffect, useSyncExternalStore } from "react";
import type { HeaderSyncDeps } from "@/hooks/headerSyncDeps";
import {
  getServerHeaderSyncStatus,
  initializeHeaderSyncState,
  registerHeaderSyncListeners,
  type HeaderSyncStatus,
} from "./headerSyncState";

export const useHeaderSyncStatus = (deps: HeaderSyncDeps): HeaderSyncStatus => {
  const syncStatus = useSyncExternalStore(
    deps.subscribeSyncStatus,
    deps.getSyncStatusSnapshot,
    getServerHeaderSyncStatus,
  );

  useEffect(() => {
    const cleanupListeners = registerHeaderSyncListeners({ deps });

    // 残留 isSyncing をクリアする。結果はストア経由で syncStatus に届く
    initializeHeaderSyncState(deps);
    const unsubscribeRemote = deps.watchRemoteChanges(() => {});

    return () => {
      cleanupListeners();
      unsubscribeRemote();
    };
  }, [deps]);

  return syncStatus;
};
