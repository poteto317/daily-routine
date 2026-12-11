import {
  downloadFromFirestore,
  getSyncStatus,
  refreshRemoteSyncStatus,
  refreshSyncStatusFromStoredRemote,
  resetStaleSyncingState,
  uploadToFirestore,
  scheduleRefreshSyncStatusFromStoredRemote,
} from "@/features/sync";
import { cancelScheduledRefreshSyncStatusFromStoredRemote } from "@/features/sync/sync/scheduleRefreshSyncStatus";

jest.mock("@/features/sync", () => ({
  ...jest.requireActual("@/features/sync"),
  downloadFromFirestore: jest.fn(),
  getSyncStatus: jest.fn(),
  refreshRemoteSyncStatus: jest.fn(),
  refreshSyncStatusFromStoredRemote: jest.fn(),
  resetStaleSyncingState: jest.fn(),
  uploadToFirestore: jest.fn(),
  scheduleRefreshSyncStatusFromStoredRemote: jest.fn(),
}));

jest.mock("@/features/sync/sync/scheduleRefreshSyncStatus", () => ({
  ...jest.requireActual("@/features/sync/sync/scheduleRefreshSyncStatus"),
  cancelScheduledRefreshSyncStatusFromStoredRemote: jest.fn(),
}));

export const mockGetSyncStatus = getSyncStatus as jest.MockedFunction<
  typeof getSyncStatus
>;

export const mockUploadToFirestore = uploadToFirestore as jest.MockedFunction<
  typeof uploadToFirestore
>;

export const mockRefreshRemoteSyncStatus =
  refreshRemoteSyncStatus as jest.MockedFunction<
    typeof refreshRemoteSyncStatus
  >;

export const mockRefreshSyncStatusFromStoredRemote =
  refreshSyncStatusFromStoredRemote as jest.MockedFunction<
    typeof refreshSyncStatusFromStoredRemote
  >;

export const mockDownloadFromFirestore =
  downloadFromFirestore as jest.MockedFunction<typeof downloadFromFirestore>;

export const mockResetStaleSyncingState =
  resetStaleSyncingState as jest.MockedFunction<typeof resetStaleSyncingState>;

export const mockScheduleRefreshSyncStatusFromStoredRemote =
  scheduleRefreshSyncStatusFromStoredRemote as jest.MockedFunction<
    typeof scheduleRefreshSyncStatusFromStoredRemote
  >;

export const mockCancelScheduledRefreshSyncStatusFromStoredRemote =
  cancelScheduledRefreshSyncStatusFromStoredRemote as jest.MockedFunction<
    typeof cancelScheduledRefreshSyncStatusFromStoredRemote
  >;

export const setupHeaderHooksMocks = () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();

  mockGetSyncStatus.mockReturnValue({
    isSyncing: false,
    lastSyncTime: null,
    localLastModified: null,
    remoteLastModified: null,
    hasRemoteChanges: false,
    hasLocalChanges: false,
    error: null,
  });
  mockRefreshRemoteSyncStatus.mockResolvedValue(undefined);
};
