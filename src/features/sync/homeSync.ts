import { isFirebaseConfigured } from "@/lib/firebase";
import { setSyncStatus } from "./sync/statusStore";
import texts from "./locales/ja.json";

export {
  getSyncStatusSnapshot,
  resetStaleSyncingState,
  subscribeSyncStatus,
} from "./sync/statusStore";
export { scheduleRefreshSyncStatusFromStoredRemote } from "./sync/scheduleRefreshSyncStatus";
export { isSyncUploadCancelledError } from "./sync/uploadSize";

const loadSync = () => import(/* webpackChunkName: "home-cloud" */ "./sync");

export const uploadToFirestore: typeof import("./sync").uploadToFirestore =
  async (options) => (await loadSync()).uploadToFirestore(options);

export const downloadFromFirestore: typeof import("./sync").downloadFromFirestore =
  async (options) => (await loadSync()).downloadFromFirestore(options);

export const watchRemoteChanges: typeof import("./sync").watchRemoteChanges = (
  callback,
) => {
  if (!isFirebaseConfigured) return () => {};

  let cancelled = false;
  let unsubscribe: (() => void) | undefined;
  void loadSync()
    .then((sync) => {
      if (!cancelled) unsubscribe = sync.watchRemoteChanges(callback);
    })
    .catch(() => {
      if (!cancelled) setSyncStatus({ error: texts.syncError.watchFailed });
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
    unsubscribe = undefined;
  };
};
