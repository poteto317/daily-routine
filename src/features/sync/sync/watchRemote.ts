import type { Unsubscribe } from "firebase/firestore";
import { getSyncErrorMessage } from "./errorMessage";
import { getDeviceId } from "./deviceId";
import { acknowledgeUploadEcho } from "./pendingUploadEcho";
import { notifyRemoteChange } from "./remoteChangeNotification";
import { setSyncStatusFromComparison } from "./remoteStatus";
import { setSyncStatus } from "./statusStore";
import { extractTimestamp } from "./timestamp";
import { subscribeUserDoc } from "./userDocWatch";
import type { SyncData } from "./types";
import texts from "../locales/ja.json";

const changeCallbacks = new Set<(hasChanges: boolean) => void>();
let bridgeUnsub: Unsubscribe | null = null;

const ensureBridge = (): void => {
  if (bridgeUnsub) return;
  bridgeUnsub = subscribeUserDoc({
    onData: (snapshot) => {
      if (!snapshot.exists()) {
        setSyncStatusFromComparison(0);
        for (const callback of changeCallbacks) {
          callback(false);
        }
        return;
      }

      const data = snapshot.data() as SyncData;
      const remoteLastModified = extractTimestamp(data.lastModified);
      acknowledgeUploadEcho(remoteLastModified);
      setSyncStatusFromComparison(remoteLastModified);

      const hasChanges =
        data.deviceId !== getDeviceId() && remoteLastModified > 0;

      for (const callback of changeCallbacks) {
        callback(hasChanges);
      }

      if (hasChanges) {
        notifyRemoteChange();
      }
    },
    onError: (error) =>
      setSyncStatus({
        error: getSyncErrorMessage(error, texts.syncError.watchFailed),
      }),
  });
};

export const watchRemoteChanges = (
  callback: (hasChanges: boolean) => void,
): Unsubscribe => {
  changeCallbacks.add(callback);
  ensureBridge();

  return () => {
    changeCallbacks.delete(callback);
    if (changeCallbacks.size > 0) return;
    bridgeUnsub?.();
    bridgeUnsub = null;
  };
};

/** テスト用 */
export const resetWatchRemoteForTests = (): void => {
  changeCallbacks.clear();
  bridgeUnsub?.();
  bridgeUnsub = null;
};
