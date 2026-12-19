import { useEffect } from "react";
import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";
import {
  scheduleRefreshSyncStatusFromStoredRemote,
  useSyncStatus,
  watchRemoteChanges,
} from "@/features/sync";
import { createCloudSyncStatusStateResult } from "./cloudSyncStatusStateResult";

export const useCloudSyncStatusState = () => {
  const syncStatus = useSyncStatus();

  useEffect(() => {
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
