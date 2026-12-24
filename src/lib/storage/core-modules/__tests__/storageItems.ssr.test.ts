/** @jest-environment node */
import {
  getStorageItem,
  getUnscopedStorageItem,
  getRawScopedStorageItem,
  getRawUnscopedStorageItem,
} from "../storageItems";

it("SSRでは個別・共通の初期値をそれぞれ複製し、旧形式はnullを返す", () => {
  const initial = { items: ["a"] };
  const scoped = getStorageItem("key", initial);
  const shared = getUnscopedStorageItem("key", initial);
  expect(scoped).toEqual(initial);
  expect(shared).toEqual(initial);
  expect(scoped.items).not.toBe(initial.items);
  expect(shared.items).not.toBe(initial.items);
  expect(scoped.items).not.toBe(shared.items);
  expect(getRawScopedStorageItem("key")).toBeNull();
  expect(getRawUnscopedStorageItem("key")).toBeNull();
});
