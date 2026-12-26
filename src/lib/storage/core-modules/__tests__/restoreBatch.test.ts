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
