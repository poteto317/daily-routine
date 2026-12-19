import { createStore } from "zustand/vanilla";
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

/** テスト用の同期状態ストア。本物と同じ zustand の vanilla store */
const headerSyncStatusStore = createStore<HeaderSyncStatus>()(
  () => emptyStatus,
);

/** テストから同期状態を変える（本物では setSyncStatus がストアを更新する） */
export const setHeaderSyncStatusForTest = (status: HeaderSyncStatus) => {
  headerSyncStatusStore.setState(status, true);
};

const subscribeToTestStore = (listener: () => void) =>
  headerSyncStatusStore.subscribe(() => listener());
const getTestStoreSnapshot = () => headerSyncStatusStore.getState();

export const headerSyncDeps: HeaderSyncDeps = {
  subscribeSyncStatus: jest.fn(subscribeToTestStore),
  getSyncStatusSnapshot: jest.fn(getTestStoreSnapshot),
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

export const mockSubscribeSyncStatus =
  headerSyncDeps.subscribeSyncStatus as jest.MockedFunction<
    HeaderSyncDeps["subscribeSyncStatus"]
  >;

export const mockGetSyncStatusSnapshot =
  headerSyncDeps.getSyncStatusSnapshot as jest.MockedFunction<
    HeaderSyncDeps["getSyncStatusSnapshot"]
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

  setHeaderSyncStatusForTest({ ...emptyStatus });
  mockSubscribeSyncStatus.mockImplementation(subscribeToTestStore);
  mockGetSyncStatusSnapshot.mockImplementation(getTestStoreSnapshot);
  mockWatchRemoteChanges.mockReturnValue(jest.fn());
};
