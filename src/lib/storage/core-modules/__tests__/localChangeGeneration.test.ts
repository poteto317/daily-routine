import {
  DIRTY_CHANGE_GENERATION,
  LOCAL_DATA_UPDATED_AT_EVENT,
  getLocalChangeGeneration,
  getLocalDataUpdatedAt,
  getSyncedChangeGeneration,
  markLocalDataChanged,
  migrateToUserStorage,
  removeStorageItem,
  removeUnscopedStorageItem,
  saveSyncedChangeGeneration,
  setCurrentUserId,
  setStorageItem,
  setUnscopedStorageItem,
  withSyncBatch,
} from "@/lib/storage/core";

/** 指定したキーへの書き込みだけを容量超過で失敗させる */
const failWritesTo = (keyPart: string) => {
  const realSetItem = Storage.prototype.setItem;
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (key.includes(keyPart)) {
      throw new DOMException("quota", "QuotaExceededError");
    }
    realSetItem.call(this, key, value);
  });
};

describe("localChangeGeneration", () => {
  let now = 1_000_000;

  /** 呼ぶたびに時計を進め、更新時刻が書かれたことを区別できるようにする */
  const tick = () => {
    now += 1000;
  };

  beforeEach(() => {
    localStorage.clear();
    setCurrentUserId("user-1");
    jest.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    setCurrentUserId(null);
  });

  it("未保存のときは世代が空文字、同期済みは null", () => {
    expect(getLocalChangeGeneration()).toBe("");
    expect(getSyncedChangeGeneration()).toBeNull();
  });

  it("markLocalDataChanged は指定した時刻を更新時刻にする", () => {
    markLocalDataChanged(12345);
    expect(getLocalDataUpdatedAt()).toBe(12345);
    expect(getLocalChangeGeneration()).not.toBe("");
  });

  it("markLocalDataChanged は世代と更新時刻を進め、通知する", () => {
    const listener = jest.fn();
    window.addEventListener(LOCAL_DATA_UPDATED_AT_EVENT, listener);

    markLocalDataChanged();
    const first = getLocalChangeGeneration();
    markLocalDataChanged();

    expect(first).not.toBe("");
    expect(getLocalChangeGeneration()).not.toBe(first);
    expect(getLocalDataUpdatedAt()).toBe(now);
    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener(LOCAL_DATA_UPDATED_AT_EVENT, listener);
  });

  it.each([
    ["setStorageItem", setStorageItem],
    ["setUnscopedStorageItem", setUnscopedStorageItem],
  ])("%s は値が変わる保存で世代を変える", (_name, save) => {
    save("todo-lists", [{ id: "1" }]);
    const first = getLocalChangeGeneration();
    save("todo-lists", [{ id: "2" }]);

    expect(first).not.toBe("");
    expect(getLocalChangeGeneration()).not.toBe(first);
  });

  it.each([
    ["setStorageItem", setStorageItem],
    ["setUnscopedStorageItem", setUnscopedStorageItem],
  ])("%s は同じ値の保存では世代を変えず、更新時刻は進める", (_name, save) => {
    save("todo-lists", [{ id: "1" }]);
    const generation = getLocalChangeGeneration();
    tick();

    save("todo-lists", [{ id: "1" }]);

    expect(getLocalChangeGeneration()).toBe(generation);
    expect(getLocalDataUpdatedAt()).toBe(now);
  });

  it.each([
    ["removeStorageItem", setStorageItem, removeStorageItem],
    [
      "removeUnscopedStorageItem",
      setUnscopedStorageItem,
      removeUnscopedStorageItem,
    ],
  ])(
    "%s は値があるキーの削除で世代を変え、無いキーでは変えない",
    (_name, save, remove) => {
      save("todo-lists", [{ id: "1" }]);
      const saved = getLocalChangeGeneration();

      remove("todo-lists");
      const removed = getLocalChangeGeneration();
      tick();
      remove("todo-lists");

      expect(removed).not.toBe(saved);
      expect(getLocalChangeGeneration()).toBe(removed);
      expect(getLocalDataUpdatedAt()).toBe(now);
    },
  );

  it("skipLocalDataUpdatedAt では世代を変えない", () => {
    setStorageItem("todo-lists", [{ id: "1" }], {
      skipLocalDataUpdatedAt: true,
    });
    removeStorageItem("todo-lists", { skipLocalDataUpdatedAt: true });

    expect(getLocalChangeGeneration()).toBe("");
  });

  it("withSyncBatch 内では世代を変えない", () => {
    withSyncBatch(() => {
      setStorageItem("todo-lists", [{ id: "1" }]);
      removeStorageItem("todo-lists");
    });

    expect(getLocalChangeGeneration()).toBe("");
  });

  it("世代の書き込みだけが失敗すると同期済み世代を消し、更新時刻は進める", () => {
    saveSyncedChangeGeneration("synced");
    failWritesTo("local-change-generation");

    setStorageItem("todo-lists", [{ id: "1" }]);

    expect(getSyncedChangeGeneration()).toBeNull();
    expect(getLocalDataUpdatedAt()).toBe(now);
  });

  it("同期済み世代の削除もできなくても例外を投げない", () => {
    failWritesTo("local-change-generation");
    jest.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("boom");
    });

    expect(() => markLocalDataChanged()).not.toThrow();
  });

  it("世代はユーザーごとに分かれる", () => {
    markLocalDataChanged();
    saveSyncedChangeGeneration(DIRTY_CHANGE_GENERATION);
    const first = getLocalChangeGeneration();

    setCurrentUserId("user-2");

    expect(getLocalChangeGeneration()).toBe("");
    expect(getSyncedChangeGeneration()).toBeNull();

    setCurrentUserId("user-1");

    expect(getLocalChangeGeneration()).toBe(first);
    expect(getSyncedChangeGeneration()).toBe(DIRTY_CHANGE_GENERATION);
  });

  it("ユーザー未確定のときは同期済み世代を読み書きしない", () => {
    setCurrentUserId(null);
    localStorage.setItem("synced-change-generation", "stale");

    saveSyncedChangeGeneration("next");

    expect(localStorage.getItem("synced-change-generation")).toBe("stale");
    expect(getSyncedChangeGeneration()).toBeNull();
  });

  it("移行で複写したら、そのユーザーの世代を変える", () => {
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));

    migrateToUserStorage("user-1");

    expect(getLocalChangeGeneration()).not.toBe("");
  });

  it("移行で複写が無く移行済みの場合は世代を変えない", () => {
    localStorage.setItem("user:user-1:_migrated", "true");

    migrateToUserStorage("user-1");

    expect(getLocalChangeGeneration()).toBe("");
  });

  it("移行で世代の書き込みに失敗しても、同期済み世代を消して更新時刻は進める", () => {
    localStorage.setItem("todo-lists", JSON.stringify([{ id: "1" }]));
    saveSyncedChangeGeneration("synced");
    failWritesTo("local-change-generation");

    migrateToUserStorage("user-1");

    expect(getSyncedChangeGeneration()).toBeNull();
    expect(getLocalDataUpdatedAt()).toBe(now);
  });
});
