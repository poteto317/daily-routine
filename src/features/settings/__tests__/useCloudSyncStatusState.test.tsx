import { act, renderHook } from "@testing-library/react";
import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";

jest.mock("../state/cloudSyncStatusStateResult", () => ({
  createCloudSyncStatusStateResult: jest.fn(),
}));

jest.mock("@/features/sync", () => ({
  getSyncStatus: jest.fn(),
  scheduleRefreshSyncStatusFromStoredRemote: jest.fn(),
  watchRemoteChanges: jest.fn(),
}));

jest.mock("@/features/sync/sync/scheduleRefreshSyncStatus", () => ({
  ...jest.requireActual("@/features/sync/sync/scheduleRefreshSyncStatus"),
  cancelScheduledRefreshSyncStatusFromStoredRemote: jest.fn(),
}));

import {
  getSyncStatus,
  scheduleRefreshSyncStatusFromStoredRemote,
  watchRemoteChanges,
} from "@/features/sync";
import { cancelScheduledRefreshSyncStatusFromStoredRemote } from "@/features/sync/sync/scheduleRefreshSyncStatus";
import { createCloudSyncStatusStateResult } from "../state/cloudSyncStatusStateResult";
import { useCloudSyncStatusState } from "../state/useCloudSyncStatusState";

describe("useCloudSyncStatusState", () => {
  const baseStatus = {
    isSyncing: false,
    lastSyncTime: null,
    localLastModified: null,
    remoteLastModified: null,
    hasRemoteChanges: false,
    hasLocalChanges: false,
    error: null,
  };

  let addEventListenerSpy: jest.SpyInstance | undefined;
  let removeEventListenerSpy: jest.SpyInstance | undefined;

  beforeEach(() => {
    jest.clearAllMocks();
    (getSyncStatus as jest.Mock).mockReturnValue(baseStatus);
    (watchRemoteChanges as jest.Mock).mockReturnValue(jest.fn());
    (createCloudSyncStatusStateResult as jest.Mock).mockImplementation(
      (args) => args,
    );
  });

  afterEach(() => {
    addEventListenerSpy?.mockRestore();
    removeEventListenerSpy?.mockRestore();
    addEventListenerSpy = undefined;
    removeEventListenerSpy = undefined;
  });

  it("初期状態を同期 status から作り、イベント購読を登録する", () => {
    addEventListenerSpy = jest.spyOn(window, "addEventListener");

    const { result } = renderHook(() => useCloudSyncStatusState());

    expect(result.current.syncStatus).toEqual(baseStatus);
    expect(createCloudSyncStatusStateResult).toHaveBeenCalledWith({
      syncStatus: baseStatus,
    });
    expect(addEventListenerSpy).toHaveBeenCalledWith(
      "sync-status-changed",
      expect.any(Function),
    );
    expect(addEventListenerSpy).toHaveBeenCalledWith(
      LOCAL_DATA_UPDATED_AT_EVENT,
      scheduleRefreshSyncStatusFromStoredRemote,
    );
    expect(watchRemoteChanges).toHaveBeenCalledWith(expect.any(Function));
  });

  it("sync-status-changed event で状態を更新する", () => {
    const nextStatus = {
      ...baseStatus,
      isSyncing: true,
      hasRemoteChanges: true,
      lastSyncTime: 123,
    };
    const { result } = renderHook(() => useCloudSyncStatusState());

    act(() => {
      window.dispatchEvent(
        new CustomEvent("sync-status-changed", {
          detail: nextStatus,
        }),
      );
    });

    expect(result.current.syncStatus).toEqual(nextStatus);
    expect(createCloudSyncStatusStateResult).toHaveBeenLastCalledWith({
      syncStatus: nextStatus,
    });
  });

  it("unmount 時にイベント購読と remote watcher を解除し cancel は呼ばない（R4）", () => {
    const unsubscribe = jest.fn();
    removeEventListenerSpy = jest.spyOn(window, "removeEventListener");

    (watchRemoteChanges as jest.Mock).mockReturnValue(unsubscribe);

    const { unmount } = renderHook(() => useCloudSyncStatusState());

    unmount();

    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      "sync-status-changed",
      expect.any(Function),
    );
    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      LOCAL_DATA_UPDATED_AT_EVENT,
      scheduleRefreshSyncStatusFromStoredRemote,
    );
    expect(unsubscribe).toHaveBeenCalled();
    expect(
      cancelScheduledRefreshSyncStatusFromStoredRemote,
    ).not.toHaveBeenCalled();
  });
});
