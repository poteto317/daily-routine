import { useCallback } from "react";
import type { HeaderSyncDeps } from "@/hooks/headerSyncDeps";
import { createHeaderSyncActionsResult } from "./headerSyncActionsResult";
import {
  runHeaderDownload,
  runHeaderUpload,
  type HeaderSyncResult,
} from "./headerSyncActions";

export type UseHeaderSyncActionsResult = {
  handleUpload: () => Promise<HeaderSyncResult>;
  handleDownload: () => Promise<HeaderSyncResult>;
};

export const useHeaderSyncActions = (
  isSyncing: boolean,
  deps: HeaderSyncDeps,
): UseHeaderSyncActionsResult => {
  const handleUpload = useCallback(async (): Promise<HeaderSyncResult> => {
    return runHeaderUpload(isSyncing, deps);
  }, [deps, isSyncing]);

  const handleDownload = useCallback(async (): Promise<HeaderSyncResult> => {
    return runHeaderDownload(isSyncing, deps);
  }, [deps, isSyncing]);

  return createHeaderSyncActionsResult({
    handleUpload,
    handleDownload,
  });
};
