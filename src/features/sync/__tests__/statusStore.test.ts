import { DEFAULT_SYNC_STATUS, SYNC_STATUS_KEY } from "../sync/constants";
import {
  getSyncStatus,
  getSyncStatusSnapshot,
  refreshSyncStatusFromStorage,
  setSyncStatus,
  resetStaleSyncingState,
  subscribeSyncStatus,
} from "../sync/statusStore";

/** ストアの購読を張り、テスト本体を実行してから外す */
const withSubscriber = (run: (listener: jest.Mock) => void) => {
  const listener = jest.fn();
  const unsubscribe = subscribeSyncStatus(listener);
  try {
    run(listener);
  } finally {
    unsubscribe();
  }
};

describe("statusStore", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("getSyncStatus", () => {
    it("localStorage が空の場合はデフォルト値を返す", () => {
      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        lastSyncTime: null,
        hasRemoteChanges: false,
        hasLocalChanges: false,
        error: null,
      });
    });

    it("localStorage に保存された値を返す", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: true, error: "err" }),
      );
      expect(getSyncStatus()).toMatchObject({ isSyncing: true, error: "err" });
    });

    it("localStorage の値が壊れている場合はデフォルト値を返す", () => {
      localStorage.setItem(SYNC_STATUS_KEY, "invalid-json{{{");
      expect(getSyncStatus()).toMatchObject({ isSyncing: false });
    });

    it.each(["null", "123", "true"])(
      "JSON として正しくてもオブジェクトでない値 %s ならデフォルト値を返す",
      (stored) => {
        localStorage.setItem(SYNC_STATUS_KEY, stored);
        expect(getSyncStatus()).toEqual(DEFAULT_SYNC_STATUS);
      },
    );

    it("保存値に無い項目はデフォルト値で補う", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ lastSyncTime: 42 }),
      );
      expect(getSyncStatus()).toEqual({
        ...DEFAULT_SYNC_STATUS,
        lastSyncTime: 42,
      });
    });

    it("localStorage の読み出しが例外を投げてもデフォルト値を返す", () => {
      const getItemSpy = jest
        .spyOn(Storage.prototype, "getItem")
        .mockImplementation(() => {
          throw new DOMException("denied", "SecurityError");
        });
      try {
        expect(getSyncStatus()).toEqual(DEFAULT_SYNC_STATUS);
      } finally {
        getItemSpy.mockRestore();
      }
    });
  });

  describe("setSyncStatus", () => {
    it("現在の状態を部分的に上書きして保存する", () => {
      setSyncStatus({ isSyncing: true, error: "テストエラー" });

      const status = getSyncStatus();
      expect(status.isSyncing).toBe(true);
      expect(status.error).toBe("テストエラー");
    });

    it("ストアの購読者に 1 回だけ通知する", () => {
      withSubscriber((listener) => {
        setSyncStatus({ isSyncing: true });
        expect(listener).toHaveBeenCalledTimes(1);
      });
    });

    it("ストアには保存後の状態全体が入る", () => {
      setSyncStatus({ error: "失敗" });
      expect(getSyncStatusSnapshot()).toEqual({
        ...DEFAULT_SYNC_STATUS,
        error: "失敗",
      });
    });

    it("sync-status-changed イベントはもう発火しない", () => {
      const handler = jest.fn();
      window.addEventListener("sync-status-changed", handler);

      try {
        setSyncStatus({ isSyncing: true, error: "イベントなし" });
        expect(handler).not.toHaveBeenCalled();
      } finally {
        window.removeEventListener("sync-status-changed", handler);
      }
    });

    it("マージ結果が現状と同じなら通知せずストレージも変えない", () => {
      setSyncStatus({ isSyncing: true, error: "同一" });
      const before = localStorage.getItem(SYNC_STATUS_KEY);
      const snapshot = getSyncStatusSnapshot();

      withSubscriber((listener) => {
        setSyncStatus({ isSyncing: true, error: "同一" });
        expect(listener).not.toHaveBeenCalled();
        expect(localStorage.getItem(SYNC_STATUS_KEY)).toBe(before);
        expect(getSyncStatusSnapshot()).toBe(snapshot);
      });
    });

    it("変更がない間は同じ参照を返す（useSyncExternalStore の snapshot に使えるように）", () => {
      setSyncStatus({ lastSyncTime: 7 });
      expect(getSyncStatusSnapshot()).toBe(getSyncStatusSnapshot());
    });

    it.each([
      ["isSyncing", { isSyncing: true }, { isSyncing: false }],
      ["error", { error: "a" }, { error: "b" }],
      ["lastSyncTime", { lastSyncTime: 1 }, { lastSyncTime: 2 }],
      ["localLastModified", { localLastModified: 1 }, { localLastModified: 2 }],
      [
        "remoteLastModified",
        { remoteLastModified: 1 },
        { remoteLastModified: 2 },
      ],
      [
        "hasRemoteChanges",
        { hasRemoteChanges: true },
        { hasRemoteChanges: false },
      ],
      [
        "hasLocalChanges",
        { hasLocalChanges: true },
        { hasLocalChanges: false },
      ],
    ] as const)("%s が違えば 2 回目も通知する", (_field, first, second) => {
      localStorage.clear();
      resetStaleSyncingState();

      withSubscriber((listener) => {
        setSyncStatus(first);
        setSyncStatus(second);
        expect(listener).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe("resetStaleSyncingState", () => {
    it("isSyncing: true が残留している場合に false にリセットする", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: true, error: null }),
      );

      resetStaleSyncingState();

      expect(getSyncStatus().isSyncing).toBe(false);
    });

    it("isSyncing: false の場合はストレージを変更しない", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: false, error: null, lastSyncTime: 12345 }),
      );

      resetStaleSyncingState();

      expect(getSyncStatus()).toMatchObject({
        isSyncing: false,
        lastSyncTime: 12345,
      });
    });

    it("isSyncing: true が残留している場合、ストアにもリセット後の状態が入る", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: true, lastSyncTime: 5 }),
      );

      resetStaleSyncingState();

      expect(getSyncStatusSnapshot()).toEqual({
        ...DEFAULT_SYNC_STATUS,
        lastSyncTime: 5,
      });
    });

    it("ストアが保存値と違えば保存値に合わせる（別タブで変わった場合など）", () => {
      setSyncStatus({ lastSyncTime: 1 });
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ lastSyncTime: 99 }),
      );

      withSubscriber((listener) => {
        resetStaleSyncingState();
        expect(listener).toHaveBeenCalledTimes(1);
      });
      expect(getSyncStatusSnapshot().lastSyncTime).toBe(99);
    });

    it("保存値とストアが同じなら通知しない", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: false, lastSyncTime: 3 }),
      );
      resetStaleSyncingState();

      withSubscriber((listener) => {
        resetStaleSyncingState();
        expect(listener).not.toHaveBeenCalled();
      });
    });

    it("sync-status-changed イベントは発火しない", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: true }),
      );
      const handler = jest.fn();
      window.addEventListener("sync-status-changed", handler);

      resetStaleSyncingState();

      expect(handler).not.toHaveBeenCalled();
      window.removeEventListener("sync-status-changed", handler);
    });
  });

  describe("refreshSyncStatusFromStorage", () => {
    it("ストアを保存値に合わせ、保存値は変えない", () => {
      setSyncStatus({ lastSyncTime: 1 });
      const stored = JSON.stringify({ isSyncing: false, lastSyncTime: 50 });
      localStorage.setItem(SYNC_STATUS_KEY, stored);

      withSubscriber((listener) => {
        refreshSyncStatusFromStorage();
        expect(listener).toHaveBeenCalledTimes(1);
      });
      expect(getSyncStatusSnapshot()).toMatchObject({
        isSyncing: false,
        lastSyncTime: 50,
      });
      expect(localStorage.getItem(SYNC_STATUS_KEY)).toBe(stored);
    });

    it.each([
      { name: "別タブが同期中でも、このタブは同期中にしない", own: false },
      { name: "このタブが同期中なら、同期中のまま保つ", own: true },
    ])("$name", ({ own }) => {
      setSyncStatus({ isSyncing: own, lastSyncTime: 1 });
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: !own, lastSyncTime: 50 }),
      );

      refreshSyncStatusFromStorage();

      expect(getSyncStatusSnapshot()).toMatchObject({
        isSyncing: own,
        lastSyncTime: 50,
      });
    });

    it("保存に失敗している間は、古い保存値でストアを上書きしない", () => {
      setSyncStatus({ error: null, lastSyncTime: 1 });
      const spy = jest
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
          throw new DOMException("QuotaExceededError");
        });
      try {
        setSyncStatus({ error: "失敗" });
        refreshSyncStatusFromStorage();
        expect(getSyncStatusSnapshot().error).toBe("失敗");
      } finally {
        spy.mockRestore();
      }

      // 保存できるようになったら、また保存値に合わせる
      setSyncStatus({ lastSyncTime: 2 });
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ lastSyncTime: 3 }),
      );
      refreshSyncStatusFromStorage();
      expect(getSyncStatusSnapshot().lastSyncTime).toBe(3);
    });

    it("保存値とストアが同じなら通知しない", () => {
      setSyncStatus({ lastSyncTime: 8 });

      withSubscriber((listener) => {
        refreshSyncStatusFromStorage();
        expect(listener).not.toHaveBeenCalled();
      });
    });
  });

  describe("ストレージアクセスエラー（SecurityError 等）", () => {
    it("localStorage.setItem が例外をスローしても setSyncStatus はエラーを投げない", () => {
      const spy = jest
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
          throw new DOMException("QuotaExceededError");
        });

      try {
        expect(() => setSyncStatus({ isSyncing: true })).not.toThrow();
      } finally {
        spy.mockRestore();
      }
    });

    it("localStorage.setItem が例外をスローしても resetStaleSyncingState はエラーを投げない", () => {
      localStorage.setItem(
        SYNC_STATUS_KEY,
        JSON.stringify({ isSyncing: true }),
      );
      const spy = jest
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(() => {
          throw new DOMException("SecurityError");
        });

      try {
        expect(() => resetStaleSyncingState()).not.toThrow();
      } finally {
        spy.mockRestore();
      }
    });
  });
});
