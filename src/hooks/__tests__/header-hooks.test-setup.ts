import type { HeaderSyncDeps, HeaderSyncStatus } from "@/hooks/headerSyncDeps";

const emptyStatus: HeaderSyncStatus = {
  isSyncing: false,
  lastSyncTime: null,
  localLastModified: null,
  remoteLastModified: null,
  hasRemoteChanges: false,
  hasLocalChanges: false,
  error: null,
};

export const headerSyncDeps: HeaderSyncDeps = {
  getSyncStatus: jest.fn(() => emptyStatus),
  resetStaleSyncingState: jest.fn(),
  scheduleRefreshSyncStatusFromStoredRemote: jest.fn(),
  watchRemoteChanges: jest.fn(() => jest.fn()),
  uploadToFirestore: jest.fn(),
  downloadFromFirestore: jest.fn(),
  isSyncUploadCancelledError: jest.fn(
    (error: unknown) =>
      typeof error === "object" &&
      error !== null &&
      (error as { code?: string }).code === "upload-cancelled",
  ),
};

export const mockGetSyncStatus = headerSyncDeps.getSyncStatus as jest.MockedFunction<
  HeaderSyncDeps["getSyncStatus"]
>;

export const mockUploadToFirestore =
  headerSyncDeps.uploadToFirestore as jest.MockedFunction<
    HeaderSyncDeps["uploadToFirestore"]
  >;

export const mockDownloadFromFirestore =
  headerSyncDeps.downloadFromFirestore as jest.MockedFunction<
    HeaderSyncDeps["downloadFromFirestore"]
  >;

export const mockResetStaleSyncingState =
  headerSyncDeps.resetStaleSyncingState as jest.MockedFunction<
    HeaderSyncDeps["resetStaleSyncingState"]
  >;

export const mockScheduleRefreshSyncStatusFromStoredRemote =
  headerSyncDeps.scheduleRefreshSyncStatusFromStoredRemote as jest.MockedFunction<
    HeaderSyncDeps["scheduleRefreshSyncStatusFromStoredRemote"]
  >;

export const mockWatchRemoteChanges =
  headerSyncDeps.watchRemoteChanges as jest.MockedFunction<
    HeaderSyncDeps["watchRemoteChanges"]
  >;

export const setupHeaderHooksMocks = () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();

  mockGetSyncStatus.mockReturnValue({ ...emptyStatus });
  mockWatchRemoteChanges.mockReturnValue(jest.fn());
};
