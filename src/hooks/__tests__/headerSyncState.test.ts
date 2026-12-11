import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";
import {
  mockGetSyncStatus,
  mockResetStaleSyncingState,
  mockScheduleRefreshSyncStatusFromStoredRemote,
  setupHeaderHooksMocks,
} from "./header-hooks.test-setup";
import {
  initializeHeaderSyncState,
  getInitialHeaderSyncStatus,
  registerHeaderSyncListeners,
} from "@/hooks/headerSyncState";

describe("headerSyncState", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
  });

  describe("getInitialHeaderSyncStatus", () => {
    it("初期状態はgetSyncStatusから取得する", () => {
      expect(getInitialHeaderSyncStatus()).toEqual(
        mockGetSyncStatus.mock.results[0]?.value,
      );
    });

    it("resetStaleSyncingState を呼び出さない（副作用なし）", () => {
      getInitialHeaderSyncStatus();

      expect(mockResetStaleSyncingState).not.toHaveBeenCalled();
    });
  });

  describe("initializeHeaderSyncState", () => {
    it("resetStaleSyncingState を呼び出す", () => {
      initializeHeaderSyncState();

      expect(mockResetStaleSyncingState).toHaveBeenCalledTimes(1);
    });

    it("実行後に sync-status-changed イベントを発火してリスナーに通知する", () => {
      const handler = jest.fn();
      window.addEventListener("sync-status-changed", handler);

      initializeHeaderSyncState();

      expect(handler).toHaveBeenCalledTimes(1);
      const event = handler.mock.calls[0]?.[0] as CustomEvent;
      expect(event.detail).toEqual(mockGetSyncStatus.mock.results[0]?.value);

      window.removeEventListener("sync-status-changed", handler);
    });
  });

  it("sync-status-changedイベントで状態更新を通知する", () => {
    const setSyncStatus = jest.fn();
    const dispose = registerHeaderSyncListeners({
      setSyncStatus,
    });

    const nextStatus = {
      isSyncing: false,
      lastSyncTime: "2026-02-13T00:00:00.000Z",
      localLastModified: null,
      remoteLastModified: null,
      hasRemoteChanges: true,
      hasLocalChanges: false,
      error: null,
    };

    window.dispatchEvent(
      new CustomEvent("sync-status-changed", { detail: nextStatus }),
    );

    expect(setSyncStatus).toHaveBeenCalledWith(nextStatus);
    dispose();
  });

  it("ローカル更新イベントで scheduleRefresh を呼ぶ", () => {
    const dispose = registerHeaderSyncListeners({
      setSyncStatus: jest.fn(),
    });

    window.dispatchEvent(new CustomEvent(LOCAL_DATA_UPDATED_AT_EVENT));

    expect(
      mockScheduleRefreshSyncStatusFromStoredRemote,
    ).toHaveBeenCalledTimes(1);
    dispose();
  });

  it("dispose はリスナー解除のみで schedule を追加呼び出ししない（R4）", () => {
    const dispose = registerHeaderSyncListeners({
      setSyncStatus: jest.fn(),
    });
    mockScheduleRefreshSyncStatusFromStoredRemote.mockClear();
    dispose();
    expect(
      mockScheduleRefreshSyncStatusFromStoredRemote,
    ).not.toHaveBeenCalled();
  });
});
