import { act, renderHook } from "@testing-library/react";
import { LOCAL_DATA_UPDATED_AT_EVENT } from "@/lib/storage/core";

jest.mock("../state/cloudSyncStatusStateResult", () => ({
  createCloudSyncStatusStateResult: jest.fn(),
}));

jest.mock("@/features/sync", () => {
  // 本物と同じ zustand ストアでフックを動かす
  const { createStore } =
    jest.requireActual<typeof import("zustand/vanilla")>("zustand/vanilla");
  const { useStore } = jest.requireActual<typeof import("zustand")>("zustand");
  const store = createStore<Record<string, unknown>>()(() => ({}));
  return {
    __testSyncStatusStore: store,
    useSyncStatus: () => useStore(store),
    refreshSyncStatusFromStorage: jest.fn(),
    scheduleRefreshSyncStatusFromStoredRemote: jest.fn(),
    watchRemoteChanges: jest.fn(),
  };
});

import * as sync from "@/features/sync";
import { createCloudSyncStatusStateResult } from "../state/cloudSyncStatusStateResult";
import { useCloudSyncStatusState } from "../state/useCloudSyncStatusState";

const {
  refreshSyncStatusFromStorage,
  scheduleRefreshSyncStatusFromStoredRemote,
  watchRemoteChanges,
} = sync;
const testStore = (
  sync as unknown as {
    __testSyncStatusStore: {
      setState: (state: unknown, replace: true) => void;
    };
  }
).__testSyncStatusStore;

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
    testStore.setState({ ...baseStatus }, true);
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

  it("初期状態を同期状態のストアから作り、ローカル更新とリモートを購読する", () => {
    addEventListenerSpy = jest.spyOn(window, "addEventListener");

    const { result } = renderHook(() => useCloudSyncStatusState());

    expect(result.current.syncStatus).toEqual(baseStatus);
    expect(createCloudSyncStatusStateResult).toHaveBeenCalledWith({
      syncStatus: baseStatus,
    });
    expect(addEventListenerSpy).toHaveBeenCalledWith(
      LOCAL_DATA_UPDATED_AT_EVENT,
      scheduleRefreshSyncStatusFromStoredRemote,
    );
    expect(addEventListenerSpy).not.toHaveBeenCalledWith(
      "sync-status-changed",
      expect.any(Function),
    );
    expect(watchRemoteChanges).toHaveBeenCalledWith(expect.any(Function));
  });

  it("mount 時にストアを保存値に合わせる（別タブでの変更を拾う）", () => {
    renderHook(() => useCloudSyncStatusState());

    expect(refreshSyncStatusFromStorage).toHaveBeenCalledTimes(1);
  });

  it("ストアが変わると状態を更新する", () => {
    const nextStatus = {
      ...baseStatus,
      isSyncing: true,
      hasRemoteChanges: true,
      lastSyncTime: 123,
    };
    const { result } = renderHook(() => useCloudSyncStatusState());

    act(() => {
      testStore.setState(nextStatus, true);
    });

    expect(result.current.syncStatus).toEqual(nextStatus);
    expect(createCloudSyncStatusStateResult).toHaveBeenLastCalledWith({
      syncStatus: nextStatus,
    });
  });

  it("unmount 時にイベント購読と remote watcher を解除する（R4: cancel は購読側で呼ばない）", () => {
    const unsubscribe = jest.fn();
    removeEventListenerSpy = jest.spyOn(window, "removeEventListener");

    (watchRemoteChanges as jest.Mock).mockReturnValue(unsubscribe);

    const { unmount } = renderHook(() => useCloudSyncStatusState());

    unmount();

    expect(removeEventListenerSpy).toHaveBeenCalledWith(
      LOCAL_DATA_UPDATED_AT_EVENT,
      scheduleRefreshSyncStatusFromStoredRemote,
    );
    expect(unsubscribe).toHaveBeenCalled();
  });
});
