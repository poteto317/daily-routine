import { act, renderHook } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { DEFAULT_SYNC_STATUS, SYNC_STATUS_KEY } from "../sync/constants";
import {
  getSyncStatusSnapshot,
  resetStaleSyncingState,
  setSyncStatus,
  subscribeSyncStatus,
} from "../sync/statusStore";
import { useSyncStatus } from "../sync/useSyncStatus";

describe("useSyncStatus", () => {
  beforeEach(() => {
    localStorage.clear();
    resetStaleSyncingState();
  });

  it("保存されている同期状態を返す", () => {
    localStorage.setItem(SYNC_STATUS_KEY, JSON.stringify({ lastSyncTime: 10 }));
    resetStaleSyncingState();

    const { result } = renderHook(() => useSyncStatus());

    expect(result.current).toEqual({
      ...DEFAULT_SYNC_STATUS,
      lastSyncTime: 10,
    });
  });

  it("setSyncStatus の変更で再描画される", () => {
    const { result } = renderHook(() => useSyncStatus());

    act(() => {
      setSyncStatus({ isSyncing: true });
    });

    expect(result.current.isSyncing).toBe(true);
  });

  it("ヘッダー（subscribe + snapshot）と設定画面（useSyncStatus）が同じ値を見る", () => {
    const header = renderHook(() =>
      useSyncExternalStore(subscribeSyncStatus, getSyncStatusSnapshot),
    );
    const settings = renderHook(() => useSyncStatus());

    act(() => {
      setSyncStatus({ hasRemoteChanges: true, lastSyncTime: 20 });
    });

    expect(header.result.current).toBe(settings.result.current);
    expect(settings.result.current).toMatchObject({
      hasRemoteChanges: true,
      lastSyncTime: 20,
    });
  });

  it("同じ値の setSyncStatus では再描画しない", () => {
    let renders = 0;
    renderHook(() => {
      renders += 1;
      return useSyncStatus();
    });
    act(() => {
      setSyncStatus({ error: "同じ" });
    });
    const afterFirst = renders;

    act(() => {
      setSyncStatus({ error: "同じ" });
    });

    expect(renders).toBe(afterFirst);
  });
});
