import {
  LOCAL_DATA_UPDATED_AT_EVENT,
  STORAGE_WRITE_FAILED_EVENT,
  getCurrentUserId,
  getRawScopedStorageItem,
  getRawUnscopedStorageItem,
  getStorageItem,
  getUnscopedStorageItem,
  getUserScopedKey,
  migrateToUserStorage,
  wasLegacyRoutineStorageCopied,
  removeStorageItem,
  removeUnscopedStorageItem,
  setCurrentUserId,
  setStorageItem,
  setUnscopedStorageItem,
  withSyncBatch,
} from "../core";

describe("storage/core user storage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    setCurrentUserId(null);
  });

  it("同名の共通キーとユーザー別キーを混ぜず、壊れたJSONだけ初期値の複製を返す", () => {
    setCurrentUserId("uid-1");
    localStorage.setItem("key", '["shared"]');
    localStorage.setItem(getUserScopedKey("key"), "legacy");
    const initial = ["default"];
    const result = getStorageItem("key", initial);
    expect(result).toEqual(initial);
    expect(result).not.toBe(initial);
    expect(getUnscopedStorageItem("key", initial)).toEqual(["shared"]);
    expect(getRawScopedStorageItem("key")).toBe("legacy");
    expect(getRawUnscopedStorageItem("key")).toBe('["shared"]');
  });

  it("setCurrentUserId/getCurrentUserId/getUserScopedKeyがユーザースコープを管理する", () => {
    expect(getCurrentUserId()).toBeNull();
    expect(getUserScopedKey("daily-routines")).toBe("daily-routines");

    setCurrentUserId("uid-1");

    expect(getCurrentUserId()).toBe("uid-1");
    expect(getUserScopedKey("daily-routines")).toBe(
      "user:uid-1:daily-routines",
    );
  });

  it("getStorageItem/setStorageItemはユーザースコープ付きキーで読み書きする", () => {
    setCurrentUserId("uid-1");

    setStorageItem("daily-routines", [{ id: "r1" }]);
    const result = getStorageItem(
      "daily-routines",
      [] as Array<{ id: string }>,
    );

    expect(localStorage.getItem("user:uid-1:daily-routines")).toBe(
      JSON.stringify([{ id: "r1" }]),
    );
    expect(
      localStorage.getItem("user:uid-1:local-data-updated-at"),
    ).not.toBeNull();
    expect(result).toEqual([{ id: "r1" }]);
  });

  it("setStorageItemはskipLocalDataUpdatedAt指定時に更新時刻を書き換えない", () => {
    setCurrentUserId("uid-1");

    setStorageItem(
      "daily-progress",
      { date: "2026-02-13" },
      {
        skipLocalDataUpdatedAt: true,
      },
    );

    expect(localStorage.getItem("user:uid-1:daily-progress")).toBe(
      JSON.stringify({ date: "2026-02-13" }),
    );
    expect(localStorage.getItem("user:uid-1:local-data-updated-at")).toBeNull();
  });

  it("setStorageItemはローカル更新イベントを発火する", () => {
    setCurrentUserId("uid-1");
    const dispatchSpy = jest.spyOn(window, "dispatchEvent");

    setStorageItem("daily-routines", [{ id: "r1" }]);

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: LOCAL_DATA_UPDATED_AT_EVENT }),
    );

    dispatchSpy.mockRestore();
  });

  it("removeStorageItemはユーザースコープ付きキーを削除する", () => {
    setCurrentUserId("uid-1");
    localStorage.setItem(
      "user:uid-1:daily-routines",
      JSON.stringify([{ id: "r1" }]),
    );

    removeStorageItem("daily-routines", {
      skipLocalDataUpdatedAt: true,
    });

    expect(localStorage.getItem("user:uid-1:daily-routines")).toBeNull();
  });

  it("removeStorageItemはローカル更新イベント用の更新時刻を書き換える", () => {
    setCurrentUserId("uid-1");
    localStorage.setItem(
      "user:uid-1:daily-routines",
      JSON.stringify([{ id: "r1" }]),
    );

    removeStorageItem("daily-routines");

    expect(
      localStorage.getItem("user:uid-1:local-data-updated-at"),
    ).not.toBeNull();
  });

  it("unscoped storage helperはcurrentUserIdに影響されない固定キーを使う", () => {
    setCurrentUserId("uid-1");

    setUnscopedStorageItem(
      "local-dev-auth-user",
      { uid: "local-user" },
      {
        skipLocalDataUpdatedAt: true,
      },
    );

    expect(getUnscopedStorageItem("local-dev-auth-user", null)).toEqual({
      uid: "local-user",
    });
    expect(localStorage.getItem("local-dev-auth-user")).toBe(
      JSON.stringify({ uid: "local-user" }),
    );
    expect(localStorage.getItem("user:uid-1:local-dev-auth-user")).toBeNull();

    removeUnscopedStorageItem("local-dev-auth-user", {
      skipLocalDataUpdatedAt: true,
    });

    expect(localStorage.getItem("local-dev-auth-user")).toBeNull();
  });

  it("migrateToUserStorageは未スコープデータをユーザースコープへ移行する", () => {
    localStorage.setItem("daily-routines", JSON.stringify([{ id: "r1" }]));
    localStorage.setItem("app-settings", JSON.stringify({ theme: "dark" }));

    migrateToUserStorage("uid-1");

    expect(localStorage.getItem("user:uid-1:daily-routines")).toBe(
      JSON.stringify([{ id: "r1" }]),
    );
    expect(localStorage.getItem("user:uid-1:app-settings")).toBe(
      JSON.stringify({ theme: "dark" }),
    );
    expect(localStorage.getItem("user:uid-1:_migrated")).toBe("true");
  });

  it("migrateToUserStorageは_migrated済みでもスコープに無いキーは複写する", () => {
    localStorage.setItem("user:uid-1:_migrated", "true");
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));
    localStorage.setItem("daily-routines", JSON.stringify([{ id: "r1" }]));

    migrateToUserStorage("uid-1");

    expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
      JSON.stringify([{ id: "1" }]),
    );
    expect(localStorage.getItem("user:uid-1:daily-routines")).toBe(
      JSON.stringify([{ id: "r1" }]),
    );
    expect(localStorage.getItem("user:uid-1:_legacy-routines-copy")).toBe(
      "true",
    );
  });

  it("migrateToUserStorageはスコープ側に既にあるキーは上書きしない", () => {
    localStorage.setItem("user:uid-1:_migrated", "true");
    localStorage.setItem(
      "user:uid-1:todo-lists",
      JSON.stringify([{ id: "kept" }]),
    );
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "new" }]));

    migrateToUserStorage("uid-1");

    expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
      JSON.stringify([{ id: "kept" }]),
    );
    expect(localStorage.getItem("todo-lists")).toBe(
      JSON.stringify([{ id: "new" }]),
    );
  });

  it("migrateToUserStorageはスコープ側が空文字なら未スコープで上書きし、未スコープ空文字は値にしない", () => {
    localStorage.setItem("user:uid-1:todo-lists", "");
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "from-old" }]));
    localStorage.setItem("meal-history", "");

    migrateToUserStorage("uid-1");

    expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
      JSON.stringify([{ id: "from-old" }]),
    );
    expect(localStorage.getItem("user:uid-1:meal-history")).toBeNull();
  });

  it("migrateToUserStorageは複写したらスコープ時計を進めイベントを出し、未スコープ時計は書かない", () => {
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));
    localStorage.setItem("local-data-updated-at", "1");
    const listener = jest.fn();
    window.addEventListener("local-data-updated-at-changed", listener);

    migrateToUserStorage("uid-1");

    const scopedAt = Number(
      localStorage.getItem("user:uid-1:local-data-updated-at"),
    );
    expect(localStorage.getItem("local-data-updated-at")).toBe("1");
    expect(scopedAt).toBeGreaterThan(1);
    expect(listener).toHaveBeenCalled();
    window.removeEventListener("local-data-updated-at-changed", listener);
  });

  it("migrateToUserStorageは複写が無いとき local-data-updated-at を書かない", () => {
    localStorage.setItem("user:uid-1:_migrated", "true");

    migrateToUserStorage("uid-1");

    expect(localStorage.getItem("user:uid-1:local-data-updated-at")).toBeNull();
  });

  it("migrateToUserStorageは setItem が失敗しても例外を投げない", () => {
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = jest.fn(() => {
      throw new Error("quota");
    });

    expect(() => migrateToUserStorage("uid-1")).not.toThrow();

    Storage.prototype.setItem = original;
  });

  it("migrateToUserStorageは更新時刻の書き込みに失敗したら、移行済みの印を付けず、次回に時刻だけを書き直す", () => {
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));
    const updated = jest.fn();
    const writeFailed = jest.fn();
    window.addEventListener(LOCAL_DATA_UPDATED_AT_EVENT, updated);
    window.addEventListener(STORAGE_WRITE_FAILED_EVENT, writeFailed);
    const original = Storage.prototype.setItem;
    const setItemSpy = jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key, value) {
        if (key === "user:uid-1:local-data-updated-at") {
          throw new Error("quota");
        }
        original.call(this, key, value);
      });

    try {
      expect(() => migrateToUserStorage("uid-1")).not.toThrow();

      expect(localStorage.getItem("user:uid-1:todo-lists")).toBe(
        JSON.stringify([{ id: "1" }]),
      );
      expect(localStorage.getItem("user:uid-1:_migrated")).toBeNull();
      expect(updated).not.toHaveBeenCalled();
      expect(writeFailed).not.toHaveBeenCalled();

      setItemSpy.mockRestore();
      migrateToUserStorage("uid-1");

      expect(
        localStorage.getItem("user:uid-1:local-data-updated-at"),
      ).not.toBeNull();
      expect(localStorage.getItem("user:uid-1:_migrated")).toBe("true");
      expect(updated).toHaveBeenCalledTimes(1);
    } finally {
      setItemSpy.mockRestore();
      window.removeEventListener(LOCAL_DATA_UPDATED_AT_EVENT, updated);
      window.removeEventListener(STORAGE_WRITE_FAILED_EVENT, writeFailed);
    }
  });

  it("migrateToUserStorageは複写後も未スコープを残し legacy 等値判定を維持する", () => {
    const routines = JSON.stringify([{ id: "r1" }]);
    localStorage.setItem("daily-routines", routines);

    migrateToUserStorage("uid-1");

    expect(localStorage.getItem("user:uid-1:daily-routines")).toBe(routines);
    expect(localStorage.getItem("daily-routines")).toBe(routines);
    expect(wasLegacyRoutineStorageCopied("uid-1")).toBe(true);
  });
});

describe("withSyncBatch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    setCurrentUserId("uid-1");
  });

  it("バッチ中は setStorageItem が setLocalDataUpdatedAt を呼ばない", () => {
    const dispatchSpy = jest.spyOn(window, "dispatchEvent");

    withSyncBatch(() => {
      setStorageItem("daily-routines", [{ id: "r1" }]);
      setStorageItem("daily-routines", [{ id: "r2" }]);
    });

    // バッチ中の2回の setStorageItem ではイベントが発火しない
    // バッチ自体は setLocalDataUpdatedAt を呼ばないため、イベントも発火しない
    expect(dispatchSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: LOCAL_DATA_UPDATED_AT_EVENT }),
    );

    dispatchSpy.mockRestore();
  });

  it("バッチ後に手動で setLocalDataUpdatedAt を呼ぶとイベントが1回だけ発火する", () => {
    const { setLocalDataUpdatedAt } = jest.requireActual(
      "../core",
    ) as typeof import("../core");
    const dispatchSpy = jest.spyOn(window, "dispatchEvent");

    withSyncBatch(() => {
      setStorageItem("daily-routines", [{ id: "r1" }]);
      setStorageItem("app-settings", { theme: "dark" });
    });
    setLocalDataUpdatedAt(Date.now());

    const calls = dispatchSpy.mock.calls.filter(
      ([e]) =>
        e instanceof CustomEvent && e.type === LOCAL_DATA_UPDATED_AT_EVENT,
    );
    expect(calls).toHaveLength(1);

    dispatchSpy.mockRestore();
  });

  it("バッチ外では setStorageItem が即座に setLocalDataUpdatedAt を呼ぶ", () => {
    const dispatchSpy = jest.spyOn(window, "dispatchEvent");

    setStorageItem("daily-routines", [{ id: "r1" }]);

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: LOCAL_DATA_UPDATED_AT_EVENT }),
    );

    dispatchSpy.mockRestore();
  });

  it("async 関数を渡すと実行前に例外を投げる", () => {
    // AsyncFunction 判定は fn() 実行前に行なわれるため、副作用は発生しない
    const asyncFn = async () => {
      setStorageItem("daily-routines", []);
    };
    expect(() => withSyncBatch(asyncFn as unknown as () => void)).toThrow(
      "withSyncBatch には同期関数のみ渡してください",
    );
  });

  it("Promise を返す関数で例外後も syncBatchDepth が正しく戻る（次のバッチが正常動作する）", () => {
    const dispatchSpy = jest.spyOn(window, "dispatchEvent");

    // () => Promise.resolve() は通常関数だが Promise を返す。
    // syncBatchDepth++ 後に instanceof Promise で例外を投げ、
    // finally で depth が 0 に戻ることを確認する。
    // （async 関数は syncBatchDepth++ 前に弾かれるため、そのパスでは深度は変化しない）
    try {
      withSyncBatch((() => Promise.resolve()) as unknown as () => void);
    } catch {
      // 例外は想定内
    }

    // 深度が正しく 0 に戻っていれば、バッチ外では即座にイベントが発火する
    setStorageItem("daily-routines", [{ id: "r1" }]);
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: LOCAL_DATA_UPDATED_AT_EVENT }),
    );

    dispatchSpy.mockRestore();
  });
});
