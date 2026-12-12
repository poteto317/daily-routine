import type { HeaderSyncDeps } from "@/hooks/headerSyncDeps";

export type HeaderSyncResult =
  | "uploaded"
  | "downloaded"
  | "failed"
  | "skipped"
  | "cancelled";

type RunSyncActionArgs = {
  isSyncing: boolean;
  run: () => Promise<void>;
  successResult: Exclude<
    HeaderSyncResult,
    "failed" | "skipped" | "cancelled"
  >;
  isSyncUploadCancelledError: HeaderSyncDeps["isSyncUploadCancelledError"];
};

export const runHeaderSyncAction = async ({
  isSyncing,
  run,
  successResult,
  isSyncUploadCancelledError,
}: RunSyncActionArgs): Promise<HeaderSyncResult> => {
  if (isSyncing) {
    return "skipped";
  }

  try {
    await run();
    return successResult;
  } catch (error) {
    if (isSyncUploadCancelledError(error)) {
      return "cancelled";
    }
    return "failed";
  }
};

export const runHeaderUpload = async (
  isSyncing: boolean,
  deps: HeaderSyncDeps,
): Promise<HeaderSyncResult> => {
  return runHeaderSyncAction({
    isSyncing,
    run: () => deps.uploadToFirestore({ warnOnLargePayload: true }),
    successResult: "uploaded",
    isSyncUploadCancelledError: deps.isSyncUploadCancelledError,
  });
};

export const runHeaderDownload = async (
  isSyncing: boolean,
  deps: HeaderSyncDeps,
): Promise<HeaderSyncResult> => {
  return runHeaderSyncAction({
    isSyncing,
    run: () => deps.downloadFromFirestore({ reload: false }),
    successResult: "downloaded",
    isSyncUploadCancelledError: deps.isSyncUploadCancelledError,
  });
};
