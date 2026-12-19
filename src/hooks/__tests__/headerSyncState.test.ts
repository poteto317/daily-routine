import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";
import {
  headerSyncDeps,
  mockResetStaleSyncingState,
  mockScheduleRefreshSyncStatusFromStoredRemote,
  setupHeaderHooksMocks,
} from "./header-hooks.test-setup";
import {
  getServerHeaderSyncStatus,
  initializeHeaderSyncState,
  registerHeaderSyncListeners,
} from "@/hooks/headerSyncState";

describe("headerSyncState", () => {
  beforeEach(() => {
    setupHeaderHooksMocks();
  });

  describe("getServerHeaderSyncStatus", () => {
    it("サーバー描画用に未同期のデフォルト値を返す", () => {
      expect(getServerHeaderSyncStatus()).toEqual({
        isSyncing: false,
        lastSyncTime: null,
        localLastModified: null,
        remoteLastModified: null,
        hasRemoteChanges: false,
        hasLocalChanges: false,
        error: null,
      });
    });

    it("毎回同じ参照を返す（useSyncExternalStore の server snapshot に使うため）", () => {
      expect(getServerHeaderSyncStatus()).toBe(getServerHeaderSyncStatus());
    });
  });

  describe("initializeHeaderSyncState", () => {
    it("resetStaleSyncingState を呼び出す", () => {
      initializeHeaderSyncState(headerSyncDeps);

      expect(headerSyncDeps.resetStaleSyncingState).toBe(
        mockResetStaleSyncingState,
      );
      expect(mockResetStaleSyncingState).toHaveBeenCalledTimes(1);
    });

    it("sync-status-changed イベントはもう発火しない（状態はストアで配る）", () => {
      const handler = jest.fn();
      window.addEventListener("sync-status-changed", handler);

      initializeHeaderSyncState(headerSyncDeps);

      expect(handler).not.toHaveBeenCalled();
      window.removeEventListener("sync-status-changed", handler);
    });
  });

  it("ローカル更新イベントで scheduleRefresh を呼ぶ", () => {
    const dispose = registerHeaderSyncListeners({ deps: headerSyncDeps });

    window.dispatchEvent(new CustomEvent(LOCAL_DATA_UPDATED_AT_EVENT));

    expect(headerSyncDeps.scheduleRefreshSyncStatusFromStoredRemote).toBe(
      mockScheduleRefreshSyncStatusFromStoredRemote,
    );
    expect(mockScheduleRefreshSyncStatusFromStoredRemote).toHaveBeenCalledTimes(
      1,
    );
    dispose();
  });

  it("dispose 後はローカル更新イベントに反応しない", () => {
    const dispose = registerHeaderSyncListeners({ deps: headerSyncDeps });
    dispose();

    window.dispatchEvent(new CustomEvent(LOCAL_DATA_UPDATED_AT_EVENT));

    expect(
      mockScheduleRefreshSyncStatusFromStoredRemote,
    ).not.toHaveBeenCalled();
  });

  it("dispose はリスナー解除のみで schedule を追加呼び出ししない（R4）", () => {
    const dispose = registerHeaderSyncListeners({ deps: headerSyncDeps });
    mockScheduleRefreshSyncStatusFromStoredRemote.mockClear();
    dispose();
    expect(
      mockScheduleRefreshSyncStatusFromStoredRemote,
    ).not.toHaveBeenCalled();
  });
});
