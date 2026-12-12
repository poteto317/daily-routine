import type { HeaderSyncDeps } from "@/hooks/headerSyncDeps";
import type { HeaderSyncResult } from "./headerSyncActions";
import type { HeaderSyncStatus } from "./headerSyncState";
import { createHeaderSyncResult } from "./headerSyncResult";
import { useHeaderSyncActions } from "./useHeaderSyncActions";
import { useHeaderSyncStatus } from "./useHeaderSyncStatus";

export type { HeaderSyncResult } from "./headerSyncActions";
export type { HeaderSyncStatus } from "./headerSyncState";

export type UseHeaderSyncResult = {
  syncStatus: HeaderSyncStatus;
  handleUpload: () => Promise<HeaderSyncResult>;
  handleDownload: () => Promise<HeaderSyncResult>;
};

export const useHeaderSync = (deps: HeaderSyncDeps): UseHeaderSyncResult => {
  const syncStatus = useHeaderSyncStatus(deps);
  const { handleUpload, handleDownload } = useHeaderSyncActions(
    syncStatus.isSyncing,
    deps,
  );

  return createHeaderSyncResult({
    syncStatus,
    handleUpload,
    handleDownload,
  });
};
