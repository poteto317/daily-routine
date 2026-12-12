import { act, renderHook } from "@testing-library/react";
import {
  headerSyncDeps,
  mockGetSyncStatus,
  mockWatchRemoteChanges,
  setupHeaderHooksMocks,
} from "./header-hooks.test-setup";
import { useHeaderSyncStatus } from "@/hooks/useHeaderSyncStatus";
import * as headerSyncState from "@/hooks/headerSyncState";

describe("useHeaderSyncStatus", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
  });

  it("初期状態を読み取り、mount 時に共有のリモート購読を張る", () => {
    const unsubscribe = jest.fn();
    mockWatchRemoteChanges.mockReturnValue(unsubscribe);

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

    expect(result.current).toEqual(mockGetSyncStatus.mock.results[0]?.value);
    expect(initializeSpy.mock.calls[0]?.[0].getSyncStatus).toBe(
      headerSyncDeps.getSyncStatus,
    );
    expect(initializeSpy.mock.calls[0]?.[0].resetStaleSyncingState).toBe(
      headerSyncDeps.resetStaleSyncingState,
    );
    expect(registerSpy.mock.calls[0]?.[0].deps.getSyncStatus).toBe(
      headerSyncDeps.getSyncStatus,
    );
    expect(
      registerSpy.mock.calls[0]?.[0].deps
        .scheduleRefreshSyncStatusFromStoredRemote,
    ).toBe(headerSyncDeps.scheduleRefreshSyncStatusFromStoredRemote);
    expect(headerSyncDeps.watchRemoteChanges).toBe(mockWatchRemoteChanges);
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

  it("sync-status-changed イベントで状態を更新する", () => {
    const { result } = renderHook(() => useHeaderSyncStatus(headerSyncDeps));

    act(() => {
      window.dispatchEvent(
        new CustomEvent("sync-status-changed", {
          detail: {
            isSyncing: false,
            lastSyncTime: "2026-02-13T00:00:00.000Z",
            localLastModified: null,
            remoteLastModified: null,
            hasRemoteChanges: true,
            hasLocalChanges: false,
            error: null,
          },
        }),
      );
    });

    expect(result.current.hasRemoteChanges).toBe(true);
    expect(result.current.lastSyncTime).toBe("2026-02-13T00:00:00.000Z");
  });

  it("ローカル更新イベントに反応できる", () => {
    renderHook(() => useHeaderSyncStatus(headerSyncDeps));

    act(() => {
      window.dispatchEvent(
        new CustomEvent("local-data-updated", {
          detail: { timestamp: 123 },
        }),
      );
    });
  });
});
