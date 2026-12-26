import { getUserScopedKey, setCurrentUserId } from "../userScope";
import { withSyncBatch } from "../storageBatch";
import { setStorageItem, removeStorageItem } from "../storageItems";

beforeEach(() => {
  localStorage.clear();
  setCurrentUserId("a");
});
afterEach(() => {
  localStorage.clear();
  setCurrentUserId(null);
});

it("復元失敗時は上書き・削除・複数回更新・新規キーをすべて元に戻す", () => {
  localStorage.setItem(getUserScopedKey("removed"), "legacy");
  localStorage.setItem(getUserScopedKey("changed"), "0");
  expect(() =>
    withSyncBatch(() => {
      setStorageItem("changed", 1);
      setStorageItem("new", []);
      removeStorageItem("removed");
      setStorageItem("changed", 2);
      throw new Error("abort");
    }, "restore"),
  ).toThrow("abort");
  expect({ ...localStorage }).toEqual({
    "user:a:removed": "legacy",
    "user:a:changed": "0",
  });
  withSyncBatch(() => setStorageItem("changed", 3), "restore");
  expect(localStorage.getItem(getUserScopedKey("changed"))).toBe("3");
});

it("復元中に別タブが変更した値は失敗時に巻き戻さない", () => {
  const key = getUserScopedKey("changed");
  expect(() =>
    withSyncBatch(() => {
      setStorageItem("changed", 1);
      localStorage.setItem(key, "99");
      throw new Error("abort");
    }, "restore"),
  ).toThrow("abort");
  expect(localStorage.getItem(key)).toBe("99");
});

it.each(["user-2", null])(
  "復元中の利用者変更後は保存・削除の対象を %s へ切り替えない",
  (next) => {
    const kept = getUserScopedKey("kept", next);
    localStorage.setItem(kept, "true");
    const didNotWrite = jest.fn();
    expect(() =>
      withSyncBatch(() => {
        setStorageItem("first", 1);
        setCurrentUserId(next);
        expect(() => removeStorageItem("kept")).toThrow();
        expect(() => setStorageItem("new", 2)).toThrow();
        didNotWrite();
      }, "restore"),
    ).toThrow();
    expect(didNotWrite).toHaveBeenCalledTimes(1);
    expect({ ...localStorage }).toEqual({ [kept]: "true" });
    expect(setStorageItem("unrelated", 1)).toBe(true);
  },
);

it("移行処理が保存エラーを捕捉しても、復元を成功扱いにしない", () => {
  const broken = {
    toJSON() {
      throw new Error("serialization");
    },
  };
  expect(() =>
    withSyncBatch(() => {
      setStorageItem("changed", 1);
      try {
        setStorageItem("bad", broken);
      } catch {
        /* 移行処理は次のキーを試す */
      }
    }, "restore"),
  ).toThrow();
  expect(localStorage.getItem(getUserScopedKey("changed"))).toBeNull();
});
