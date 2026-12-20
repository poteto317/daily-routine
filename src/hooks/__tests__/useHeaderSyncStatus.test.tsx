import { act, renderHook } from "@testing-library/react";
import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";
import {
  headerSyncDeps,
  mockGetSyncStatusSnapshot,
  mockScheduleRefreshSyncStatusFromStoredRemote,
  mockSubscribeSyncStatus,
  mockWatchRemoteChanges,
  setHeaderSyncStatusForTest,
  setupHeaderHooksMocks,
} from "./header-hooks.test-setup";
import { useHeaderSyncStatus } from "@/hooks/useHeaderSyncStatus";
import * as headerSyncState from "@/hooks/headerSyncState";

const baseStatus = {
  isSyncing: false,
  lastSyncTime: null,
  localLastModified: null,
  remoteLastModified: null,
  hasRemoteChanges: false,
  hasLocalChanges: false,
  error: null,
};

describe("useHeaderSyncStatus", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
  });

  it("ストアの現在値を返し、mount 時に共有のリモート購読を張る", () => {
    const unsubscribe = jest.fn();
    mockWatchRemoteChanges.mockReturnValue(unsubscribe);
    setHeaderSyncStatusForTest({ ...baseStatus, lastSyncTime: 42 });

    const initializeSpy = jest.spyOn(
      headerSyncState,
      "initializeHeaderSyncState",
    );
    const registerSpy = jest.spyOn(
      headerSyncState,
      "registerHeaderSyncListeners",
    );

    const { result, unmount } = renderHook(() =>
      useHeaderSyncStatus(headerSyncDeps),
    );

    expect(result.current.lastSyncTime).toBe(42);
    expect(mockGetSyncStatusSnapshot).toHaveBeenCalled();
    expect(mockSubscribeSyncStatus).toHaveBeenCalled();
    expect(initializeSpy.mock.calls[0]?.[0]).toBe(headerSyncDeps);
    expect(registerSpy.mock.calls[0]?.[0].deps).toBe(headerSyncDeps);
    expect(mockWatchRemoteChanges).toHaveBeenCalledTimes(1);
    expect(typeof mockWatchRemoteChanges.mock.calls[0]?.[0]).toBe("function");
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);

    initializeSpy.mockRestore();
    registerSpy.mockRestore();
  });

  it("mount 時に initializeHeaderSyncState を呼び出して残留 isSyncing をリセットする", async () => {
    const initializeSpy = jest
      .spyOn(headerSyncState, "initializeHeaderSyncState")
      .mockImplementation(() => {});

    renderHook(() => useHeaderSyncStatus(headerSyncDeps));

    await act(async () => {});

    expect(initializeSpy).toHaveBeenCalledTimes(1);
    expect(initializeSpy.mock.calls[0]?.[0]).toBe(headerSyncDeps);

    initializeSpy.mockRestore();
  });

  it("ストアが変わると状態を更新する", () => {
    const { result } = renderHook(() => useHeaderSyncStatus(headerSyncDeps));

    act(() => {
      setHeaderSyncStatusForTest({
        ...baseStatus,
        lastSyncTime: 1_771_000_000_000,
        hasRemoteChanges: true,
      });
    });

    expect(result.current.hasRemoteChanges).toBe(true);
    expect(result.current.lastSyncTime).toBe(1_771_000_000_000);
  });

  it("unmount 時にストアの購読を外す", () => {
    const unsubscribeStore = jest.fn();
    mockSubscribeSyncStatus.mockImplementation(() => unsubscribeStore);

    const { unmount } = renderHook(() => useHeaderSyncStatus(headerSyncDeps));
    expect(unsubscribeStore).not.toHaveBeenCalled();

    unmount();

    expect(unsubscribeStore).toHaveBeenCalledTimes(1);
  });

  it("ローカル更新イベントで同期状態の再計算を予約する", () => {
    renderHook(() => useHeaderSyncStatus(headerSyncDeps));

    act(() => {
      window.dispatchEvent(
        new CustomEvent(LOCAL_DATA_UPDATED_AT_EVENT, {
          detail: { timestamp: 123 },
        }),
      );
    });

    expect(mockScheduleRefreshSyncStatusFromStoredRemote).toHaveBeenCalledTimes(
      1,
    );
  });
});
