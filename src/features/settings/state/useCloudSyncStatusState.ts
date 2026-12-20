import { useEffect } from "react";
import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";
import {
  refreshSyncStatusFromStorage,
  scheduleRefreshSyncStatusFromStoredRemote,
  useSyncStatus,
  watchRemoteChanges,
} from "@/features/sync";
import { createCloudSyncStatusStateResult } from "./cloudSyncStatusStateResult";

export const useCloudSyncStatusState = () => {
  const syncStatus = useSyncStatus();

  useEffect(() => {
    // 別タブなどで保存値が変わっていても、開いた時点の値を表示する
    refreshSyncStatusFromStorage();
    window.addEventListener(
      LOCAL_DATA_UPDATED_AT_EVENT,
      scheduleRefreshSyncStatusFromStoredRemote,
    );
    const unsubscribe = watchRemoteChanges(() => {
      // Remote changes are reflected via sync status updates.
    });

    return () => {
      window.removeEventListener(
        LOCAL_DATA_UPDATED_AT_EVENT,
        scheduleRefreshSyncStatusFromStoredRemote,
      );
      unsubscribe();
    };
  }, []);

  return createCloudSyncStatusStateResult({
    syncStatus,
  });
};
